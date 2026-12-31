package et.dubesure.dubebook;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.List;

@RestController
@RequestMapping("/api")
class LedgerController {
    private final CustomerRepository customers;
    private final LedgerEntryRepository entries;

    LedgerController(CustomerRepository customers, LedgerEntryRepository entries) {
        this.customers = customers;
        this.entries = entries;
    }

    @GetMapping("/dashboard")
    DashboardView dashboard(@AuthenticationPrincipal ShopAccount account) {
        List<LedgerEntry> all = entries.findAllByShopIdOrderByCreatedAtDesc(account.id);
        BigDecimal balance = all.stream().map(this::signedAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        Instant monthStart = YearMonth.now(ZoneOffset.UTC).atDay(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        BigDecimal monthCredit = all.stream()
                .filter(entry -> entry.type == EntryType.CREDIT && !entry.createdAt.isBefore(monthStart))
                .map(entry -> entry.amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        long waiting = all.stream().filter(entry -> entry.status == ConfirmationStatus.WAITING).count();
        return new DashboardView(customers.countByShop_IdAndArchivedAtIsNull(account.id), balance, waiting, monthCredit);
    }

    @GetMapping("/customers")
    List<CustomerView> customers(@AuthenticationPrincipal ShopAccount account) {
        List<LedgerEntry> all = entries.findAllByShopIdOrderByCreatedAtDesc(account.id);
        return customers.findAllByShop_IdAndArchivedAtIsNullOrderByNameAsc(account.id).stream().map(customer -> {
            List<LedgerEntry> customerEntries = all.stream()
                    .filter(entry -> entry.getCustomer().getId().equals(customer.id)).toList();
            BigDecimal balance = customerEntries.stream().map(this::signedAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            Instant lastActivity = customerEntries.stream().map(entry -> entry.createdAt).findFirst().orElse(null);
            return new CustomerView(customer.id, customer.name, customer.phone, customer.creditLimit, balance, lastActivity);
        }).toList();
    }

    @PostMapping("/customers")
    @ResponseStatus(HttpStatus.CREATED)
    CustomerView addCustomer(@AuthenticationPrincipal ShopAccount account,
                             @Valid @RequestBody CreateCustomerRequest request) {
        Customer customer = customers.save(new Customer(account, request.name().trim(),
                request.phone().trim(), request.creditLimit()));
        return new CustomerView(customer.id, customer.name, customer.phone, customer.creditLimit, BigDecimal.ZERO, null);
    }

    @DeleteMapping("/customers/{customerId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void archiveCustomer(@AuthenticationPrincipal ShopAccount account, @PathVariable Long customerId) {
        Customer customer = customers.findByIdAndShop_IdAndArchivedAtIsNull(customerId, account.id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Customer not found"));
        customer.archivedAt = Instant.now();
        customers.save(customer);
    }

    @GetMapping("/entries")
    List<EntryView> listEntries(@AuthenticationPrincipal ShopAccount account) {
        return entries.findAllByShopIdOrderByCreatedAtDesc(account.id).stream().map(this::toView).toList();
    }

    @GetMapping("/customers/{customerId}/entries")
    List<EntryView> customerEntries(@AuthenticationPrincipal ShopAccount account, @PathVariable Long customerId) {
        if (customers.findByIdAndShop_Id(customerId, account.id).isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Customer not found");
        }
        return entries.findByCustomerIdAndShopIdOrderByCreatedAtDesc(customerId, account.id)
                .stream().map(this::toView).toList();
    }

    @PostMapping("/entries")
    @ResponseStatus(HttpStatus.CREATED)
    EntryView addEntry(@AuthenticationPrincipal ShopAccount account,
                       @Valid @RequestBody CreateEntryRequest request) {
        Customer customer = customers.findByIdAndShop_IdAndArchivedAtIsNull(request.customerId(), account.id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Customer not found"));
        BigDecimal currentBalance = entries.findByCustomerIdAndShopIdOrderByCreatedAtDesc(customer.id, account.id).stream()
                .map(this::signedAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal nextBalance = currentBalance.add(request.type() == EntryType.CREDIT
                ? request.amount() : request.amount().negate());
        if (nextBalance.compareTo(BigDecimal.ZERO) < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment cannot exceed the customer's balance");
        }
        if (request.type() == EntryType.CREDIT && customer.creditLimit.signum() > 0
                && nextBalance.compareTo(customer.creditLimit) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This entry exceeds the customer's credit limit");
        }
        LedgerEntry entry = entries.save(new LedgerEntry(customer, request.type(), request.amount(),
                request.description() == null ? "" : request.description().trim()));
        return toView(entry);
    }

    @PatchMapping("/entries/{entryId}/confirmation")
    @Transactional
    EntryView confirmEntry(@AuthenticationPrincipal ShopAccount account, @PathVariable Long entryId,
                           @Valid @RequestBody ConfirmationRequest request) {
        if (request.status() == ConfirmationStatus.WAITING) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Confirmation must be confirmed or disputed");
        }
        LedgerEntry entry = entries.findByIdAndShopIdWithCustomer(entryId, account.id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Entry not found"));
        if (entry.status != ConfirmationStatus.WAITING) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This entry has already been answered");
        }
        entry.status = request.status();
        return toView(entries.save(entry));
    }

    private BigDecimal signedAmount(LedgerEntry entry) {
        return entry.type == EntryType.CREDIT ? entry.amount : entry.amount.negate();
    }

    private EntryView toView(LedgerEntry entry) {
        return new EntryView(entry.id, entry.getCustomer().getId(), entry.getCustomer().getName(), entry.type,
                entry.amount, entry.description, entry.status, entry.createdAt);
    }
}

package et.dubesure.dubebook;

import jakarta.persistence.*;
import jakarta.validation.constraints.*;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.List;

enum EntryType {
    CREDIT, PAYMENT
}

enum ConfirmationStatus {
    WAITING, CONFIRMED, DISPUTED
}

@Entity
@Table(name = "shop_accounts")
class ShopAccount implements UserDetails {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @Column(nullable = false, length = 100)
    String shopName;

    @Column(nullable = false, length = 100)
    String ownerName;

    @Column(nullable = false, unique = true, length = 160)
    String email;

    @Column(nullable = false, length = 30)
    String phone;

    @Column(nullable = false, length = 100)
    String passwordHash;

    @Column(nullable = false, updatable = false)
    Instant createdAt = Instant.now();

    protected ShopAccount() {}

    ShopAccount(String shopName, String ownerName, String email, String phone, String passwordHash) {
        this.shopName = shopName;
        this.ownerName = ownerName;
        this.email = email;
        this.phone = phone;
        this.passwordHash = passwordHash;
    }

    public Long getId() {
        return id;
    }

    public String getShopName() {
        return shopName;
    }

    public String getOwnerName() {
        return ownerName;
    }

    public String getEmail() {
        return email;
    }

    public String getPhone() {
        return phone;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_SHOP_OWNER"));
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return email;
    }
}

@Entity
@Table(name = "customers")
class Customer {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @Column(nullable = false, length = 100)
    String name;

    @Column(nullable = false, length = 30)
    String phone;

    @Column(nullable = false, precision = 12, scale = 2)
    BigDecimal creditLimit;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "shop_id")
    ShopAccount shop;

    @Column(nullable = false, updatable = false)
    Instant createdAt = Instant.now();

    Instant archivedAt;

    protected Customer() {}

    Customer(ShopAccount shop, String name, String phone, BigDecimal creditLimit) {
        this.shop = shop;
        this.name = name;
        this.phone = phone;
        this.creditLimit = creditLimit;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public ShopAccount getShop() {
        return shop;
    }
}

@Entity
@Table(name = "ledger_entries")
class LedgerEntry {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    Customer customer;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    EntryType type;

    @Column(nullable = false, precision = 12, scale = 2)
    BigDecimal amount;

    @Column(length = 240)
    String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    ConfirmationStatus status = ConfirmationStatus.WAITING;

    @Column(nullable = false, updatable = false)
    Instant createdAt = Instant.now();

    protected LedgerEntry() {}

    LedgerEntry(Customer customer, EntryType type, BigDecimal amount, String description) {
        this.customer = customer;
        this.type = type;
        this.amount = amount;
        this.description = description;
    }

    public Long getId() {
        return id;
    }

    public Customer getCustomer() {
        return customer;
    }
}

record CreateCustomerRequest(
        @NotBlank @Size(max = 100) String name,
        @NotBlank @Pattern(regexp = "^[+0-9][0-9 +()-]{6,28}$") String phone,
        @NotNull @DecimalMin("0.00") @Digits(integer = 10, fraction = 2) BigDecimal creditLimit
) {}

record RegisterShopRequest(
        @NotBlank @Size(max = 100) String shopName,
        @NotBlank @Size(max = 100) String ownerName,
        @NotBlank @Email @Size(max = 160) String email,
        @NotBlank @Pattern(regexp = "^[+0-9][0-9 +()-]{6,28}$") String phone,
        @NotBlank @Size(min = 10, max = 72) String password
) {}

record ShopAccountView(Long id, String shopName, String ownerName, String email, String phone) {
    static ShopAccountView from(ShopAccount account) {
        return new ShopAccountView(account.id, account.shopName, account.ownerName, account.email, account.phone);
    }
}

record CsrfView(String token) {}

record CreateEntryRequest(
        @NotNull Long customerId,
        @NotNull EntryType type,
        @NotNull @DecimalMin(value = "0.01") @Digits(integer = 10, fraction = 2) BigDecimal amount,
        @Size(max = 240) String description
) {}

record ConfirmationRequest(@NotNull ConfirmationStatus status) {}

record CustomerView(Long id, String name, String phone, BigDecimal creditLimit,
                    BigDecimal balance, Instant lastActivity) {}

record EntryView(Long id, Long customerId, String customerName, EntryType type, BigDecimal amount,
                 String description, ConfirmationStatus status, Instant createdAt) {}

record DashboardView(long customerCount, BigDecimal outstandingBalance,
                     long waitingConfirmations, BigDecimal creditThisMonth) {}

package et.dubesure.dubebook;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.math.BigDecimal;
import java.util.List;

@Configuration
class DemoData {
    @Bean
    CommandLineRunner seedDemoData(CustomerRepository customers, LedgerEntryRepository entries,
                                   ShopAccountRepository accounts,
                                   org.springframework.security.crypto.password.PasswordEncoder passwordEncoder,
                                   @Value("${app.demo-data:true}") boolean enabled) {
        return args -> {
            if (!enabled) return;

            ShopAccount demoAccount = accounts.findByEmailIgnoreCase("demo@dubesure.app")
                    .orElseGet(() -> accounts.save(new ShopAccount(
                            "Abebe's Mini Mart",
                            "Abebe Getachew",
                            "demo@dubesure.app",
                            "+251 911 000 000",
                            passwordEncoder.encode("DubeSureDemo2026!")
                    )));

            for (Customer customer : customers.findAllByShopIsNull()) {
                customer.shop = demoAccount;
                customers.save(customer);
            }

            if (customers.countByShop_Id(demoAccount.id) > 0) return;

            Customer hana = customers.save(new Customer(demoAccount, "Hana Bekele", "+251 911 234 567",
                    new BigDecimal("2000.00")));
            Customer dawit = customers.save(new Customer(demoAccount, "Dawit Tadesse", "+251 922 345 678",
                    new BigDecimal("1500.00")));
            Customer selam = customers.save(new Customer(demoAccount, "Selam Worku", "+251 933 456 789",
                    new BigDecimal("2500.00")));
            entries.saveAll(List.of(
                    new LedgerEntry(hana, EntryType.CREDIT, new BigDecimal("240.00"), "Groceries"),
                    new LedgerEntry(hana, EntryType.PAYMENT, new BigDecimal("100.00"), "Cash payment"),
                    new LedgerEntry(dawit, EntryType.CREDIT, new BigDecimal("380.00"), "Cooking oil & flour"),
                    new LedgerEntry(selam, EntryType.CREDIT, new BigDecimal("125.00"), "Coffee and sugar")
            ));
        };
    }
}

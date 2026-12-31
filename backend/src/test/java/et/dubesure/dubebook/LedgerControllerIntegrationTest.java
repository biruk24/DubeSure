package et.dubesure.dubebook;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;

import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class LedgerControllerIntegrationTest {
    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private CustomerRepository customers;

    @Autowired
    private ShopAccountRepository accounts;

    @Autowired
    private LedgerEntryRepository entries;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private ShopAccount account;
    private Customer customer;

    @BeforeEach
    void setUp() {
        entries.deleteAll();
        customers.deleteAll();
        accounts.deleteAll();

        account = accounts.save(new ShopAccount(
                "Abebe's Mini Mart", "Abebe Getachew", "demo@dubesure.app",
                "+251 911 000 000", passwordEncoder.encode("DubeSureDemo2026!")));
        customer = customers.save(new Customer(account,
                "Hana Bekele", "+251 911 234 567", new BigDecimal("500.00")));
        entries.save(new LedgerEntry(customer, EntryType.CREDIT, new BigDecimal("240.00"), "Groceries"));
        entries.save(new LedgerEntry(customer, EntryType.PAYMENT, new BigDecimal("100.00"), "Cash payment"));
    }

    @Test
    void dashboardAndCustomerListReturnTotalsForLazyCustomerRelations() throws Exception {
        mockMvc.perform(get("/api/dashboard").with(user(account)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customerCount").value(1))
                .andExpect(jsonPath("$.outstandingBalance").value(140.0));

        mockMvc.perform(get("/api/customers").with(user(account)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Hana Bekele"))
                .andExpect(jsonPath("$[0].balance").value(140.0));

        mockMvc.perform(get("/api/entries").with(user(account)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].customerName").value("Hana Bekele"));
    }

    @Test
    void creditEntryCanBeConfirmedAndCannotBeAnsweredTwice() throws Exception {
        MvcResult created = mockMvc.perform(post("/api/entries")
                        .with(user(account)).with(csrf())
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"customerId":%d,"type":"CREDIT","amount":50.00,"description":"Bread"}
                                """.formatted(customer.id)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.customerName").value("Hana Bekele"))
                .andExpect(jsonPath("$.status").value("WAITING"))
                .andReturn();

        long entryId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();
        String confirmation = """
                {"status":"CONFIRMED"}
                """;
        mockMvc.perform(patch("/api/entries/{entryId}/confirmation", entryId)
                        .with(user(account)).with(csrf()).contentType(APPLICATION_JSON).content(confirmation))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"));

        mockMvc.perform(patch("/api/entries/{entryId}/confirmation", entryId)
                        .with(user(account)).with(csrf()).contentType(APPLICATION_JSON).content(confirmation))
                .andExpect(status().isConflict());
    }

    @Test
    void creditLimitAndOverpaymentAreRejected() throws Exception {
        mockMvc.perform(post("/api/entries")
                        .with(user(account)).with(csrf())
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"customerId":%d,"type":"CREDIT","amount":400.00}
                                """.formatted(customer.id)))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/entries")
                        .with(user(account)).with(csrf())
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"customerId":%d,"type":"PAYMENT","amount":200.00}
                                """.formatted(customer.id)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void registrationCreatesHashedAccountAndLoginEstablishesSession() throws Exception {
        String registration = """
                {
                  "shopName":"New Neighbourhood Shop",
                  "ownerName":"Mekdes Abebe",
                  "email":"mekdes@example.com",
                  "phone":"+251 911 222 333",
                  "password":"StrongPass2026!"
                }
                """;
        mockMvc.perform(post("/api/auth/register").with(csrf())
                        .contentType(APPLICATION_JSON).content(registration))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.shopName").value("New Neighbourhood Shop"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        MvcResult login = mockMvc.perform(post("/api/auth/login").with(csrf())
                        .param("username", "mekdes@example.com")
                        .param("password", "StrongPass2026!"))
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession session = (MockHttpSession) login.getRequest().getSession(false);
        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("mekdes@example.com"))
                .andExpect(jsonPath("$.ownerName").value("Mekdes Abebe"));
    }

    @Test
    void shopOwnersCannotReadAnotherShopsCustomers() throws Exception {
        ShopAccount otherShop = accounts.save(new ShopAccount(
                "Other Shop", "Other Owner", "other@example.com",
                "+251 922 111 222", passwordEncoder.encode("AnotherPass2026!")));
        customers.save(new Customer(otherShop, "Private Customer", "+251 911 555 666", BigDecimal.ZERO));

        mockMvc.perform(get("/api/customers").with(user(account)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Hana Bekele"));
    }

    @Test
    void deletingCustomerArchivesThemAndPreservesLedgerHistory() throws Exception {
        mockMvc.perform(delete("/api/customers/{customerId}", customer.id)
                        .with(user(account)).with(csrf()).header("Origin", "http://127.0.0.1:5173"))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/customers").with(user(account)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/dashboard").with(user(account)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customerCount").value(0))
                .andExpect(jsonPath("$.outstandingBalance").value(140.0));
        mockMvc.perform(get("/api/entries").with(user(account)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].customerName").value("Hana Bekele"));

        mockMvc.perform(post("/api/entries")
                        .with(user(account)).with(csrf())
                        .contentType(APPLICATION_JSON)
                        .content("""
                                {"customerId":%d,"type":"PAYMENT","amount":10.00}
                                """.formatted(customer.id)))
                .andExpect(status().isNotFound());
    }

    @Test
    void shopOwnerCannotArchiveAnotherShopsCustomer() throws Exception {
        ShopAccount otherShop = accounts.save(new ShopAccount(
                "Other Shop", "Other Owner", "other@example.com",
                "+251 922 111 222", passwordEncoder.encode("AnotherPass2026!")));
        Customer privateCustomer = customers.save(new Customer(otherShop, "Private Customer",
                "+251 911 555 666", BigDecimal.ZERO));

        mockMvc.perform(delete("/api/customers/{customerId}", privateCustomer.id)
                        .with(user(account)).with(csrf()))
                .andExpect(status().isNotFound());
        org.junit.jupiter.api.Assertions.assertTrue(
                customers.findByIdAndShop_IdAndArchivedAtIsNull(privateCustomer.id, otherShop.id).isPresent());
    }
}

package et.dubesure.dubebook;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

interface CustomerRepository extends JpaRepository<Customer, Long> {
    List<Customer> findAllByShop_IdAndArchivedAtIsNullOrderByNameAsc(Long shopId);
    List<Customer> findAllByShopIsNull();
    long countByShop_Id(Long shopId);
    long countByShop_IdAndArchivedAtIsNull(Long shopId);
    java.util.Optional<Customer> findByIdAndShop_Id(Long id, Long shopId);
    java.util.Optional<Customer> findByIdAndShop_IdAndArchivedAtIsNull(Long id, Long shopId);
}

interface ShopAccountRepository extends JpaRepository<ShopAccount, Long> {
    java.util.Optional<ShopAccount> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
}

interface LedgerEntryRepository extends JpaRepository<LedgerEntry, Long> {
    @Query("select entry from LedgerEntry entry join fetch entry.customer customer " +
            "where customer.shop.id = :shopId order by entry.createdAt desc")
    List<LedgerEntry> findAllByShopIdOrderByCreatedAtDesc(@Param("shopId") Long shopId);

    @Query("select entry from LedgerEntry entry join fetch entry.customer " +
            "where entry.customer.id = :customerId and entry.customer.shop.id = :shopId " +
            "order by entry.createdAt desc")
    List<LedgerEntry> findByCustomerIdAndShopIdOrderByCreatedAtDesc(
            @Param("customerId") Long customerId, @Param("shopId") Long shopId);

    @Query("select entry from LedgerEntry entry join fetch entry.customer customer " +
            "where entry.id = :entryId and customer.shop.id = :shopId")
    Optional<LedgerEntry> findByIdAndShopIdWithCustomer(
            @Param("entryId") Long entryId, @Param("shopId") Long shopId);
}

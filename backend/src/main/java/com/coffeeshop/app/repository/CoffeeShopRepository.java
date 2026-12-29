package com.coffeeshop.app.repository;

import com.coffeeshop.app.domain.City;
import com.coffeeshop.app.domain.CoffeeShop;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CoffeeShopRepository extends JpaRepository<CoffeeShop, Long> {
    @Query("SELECT DISTINCT s FROM CoffeeShop s " +
           "JOIN FETCH s.city " +
           "JOIN FETCH s.status " +
           "JOIN FETCH s.company " +
           "WHERE s.city = :city AND s.company.blockedAt IS NULL")
    List<CoffeeShop> findByCityWithDetails(@Param("city") City city);

    @Query("SELECT DISTINCT s FROM CoffeeShop s " +
           "JOIN FETCH s.city " +
           "JOIN FETCH s.status " +
           "JOIN FETCH s.company " +
           "WHERE s.company.blockedAt IS NULL AND (LOWER(s.name) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(s.city.name) LIKE LOWER(CONCAT('%', :query, '%')) OR " +
           "LOWER(s.address) LIKE LOWER(CONCAT('%', :query, '%')))")
    List<CoffeeShop> searchByNameOrCityOrAddress(@Param("query") String query);

    @Query("SELECT DISTINCT s FROM CoffeeShop s " +
           "JOIN FETCH s.city " +
           "JOIN FETCH s.status " +
           "JOIN FETCH s.company " +
           "WHERE s.company.blockedAt IS NULL")
    List<CoffeeShop> findAllVisibleWithDetails();

    /** Every shop, including those of blocked companies. */
    @Query("SELECT s FROM CoffeeShop s " +
           "JOIN FETCH s.city " +
           "JOIN FETCH s.status " +
           "LEFT JOIN FETCH s.company c " +
           "ORDER BY s.name")
    List<CoffeeShop> findAllWithCompany();

    @Query("SELECT s FROM CoffeeShop s " +
           "JOIN FETCH s.city " +
           "JOIN FETCH s.status " +
           "JOIN FETCH s.company c " +
           "WHERE c.id = :companyId " +
           "ORDER BY s.name")
    List<CoffeeShop> findByCompanyWithDetails(@Param("companyId") Long companyId);

    /** Drops the shop from staff members who do not work for its (new) network. */
    @Modifying
    @Query(value = "DELETE FROM user_assigned_shops a USING users u WHERE u.id = a.user_id AND a.shop_id = :shopId " +
                   "AND u.company_id IS DISTINCT FROM (SELECT company_id FROM coffee_shops WHERE id = :shopId)",
           nativeQuery = true)
    void removeForeignAssignments(@Param("shopId") Long shopId);

    @Query("SELECT DISTINCT s FROM CoffeeShop s " +
           "JOIN FETCH s.city " +
           "JOIN FETCH s.status " +
           "WHERE s.id = :id")
    Optional<CoffeeShop> findByIdWithDetails(@Param("id") Long id);

    @Query("SELECT s FROM CoffeeShop s " +
           "JOIN FETCH s.city " +
           "JOIN FETCH s.status " +
           "WHERE s.status.code = :statusCode AND s.company.blockedAt IS NULL " +
           "ORDER BY s.id ASC")
    List<CoffeeShop> findFirstByStatusCode(@Param("statusCode") String statusCode, Pageable pageable);
}

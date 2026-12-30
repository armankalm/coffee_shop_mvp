package com.coffeeshop.app.repository;

import com.coffeeshop.app.domain.Product;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ProductRepository extends JpaRepository<Product, Long> {

    // Customer menu and staff catalog: products on the stop list included, soft-deleted ones excluded.
    @Query("SELECT DISTINCT p FROM Product p " +
           "LEFT JOIN FETCH p.availableToppings t " +
           "LEFT JOIN FETCH t.type " +
           "LEFT JOIN FETCH t.incompatibleWith " +
           "JOIN FETCH p.category " +
           "WHERE p.deletedAt IS NULL AND p.coffeeShop.id = :shopId " +
           "ORDER BY p.name")
    List<Product> findAllNotDeletedWithToppingsByShop(@Param("shopId") Long shopId);

    @Query("SELECT DISTINCT p FROM Product p " +
           "LEFT JOIN FETCH p.availableToppings t " +
           "LEFT JOIN FETCH t.type " +
           "LEFT JOIN FETCH t.incompatibleWith " +
           "JOIN FETCH p.category " +
           "JOIN FETCH p.coffeeShop " +
           "WHERE p.id = :id")
    Optional<Product> findByIdWithToppings(@Param("id") Long id);
}

package com.coffeeshop.app.repository;

import com.coffeeshop.app.domain.RefToppingType;
import com.coffeeshop.app.domain.Topping;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Repository
public interface ToppingRepository extends JpaRepository<Topping, Long> {
    List<Topping> findByType(RefToppingType type);

    @Query("SELECT DISTINCT t FROM Topping t " +
           "LEFT JOIN FETCH t.incompatibleWith ic " +
           "LEFT JOIN FETCH ic.type " +
           "JOIN FETCH t.type")
    List<Topping> findAllWithIncompatibilities();

    @Query("SELECT DISTINCT t FROM Topping t " +
           "LEFT JOIN FETCH t.incompatibleWith ic " +
           "LEFT JOIN FETCH ic.type " +
           "JOIN FETCH t.type " +
           "WHERE t.id = :id")
    Optional<Topping> findByIdWithIncompatibilities(@Param("id") Long id);

    @Query("SELECT DISTINCT t FROM Topping t " +
           "LEFT JOIN FETCH t.incompatibleWith ic " +
           "LEFT JOIN FETCH ic.type " +
           "JOIN FETCH t.type " +
           "WHERE t.id IN :ids")
    List<Topping> findAllByIdWithIncompatibilities(@Param("ids") Collection<Long> ids);

    /** Stop list of one shop. */
    @Query(value = "SELECT topping_id FROM shop_stopped_toppings WHERE shop_id = :shopId", nativeQuery = true)
    Set<Long> findStoppedIds(@Param("shopId") Long shopId);

    @Modifying
    @Query(value = "INSERT INTO shop_stopped_toppings (shop_id, topping_id) VALUES (:shopId, :toppingId) " +
                   "ON CONFLICT DO NOTHING", nativeQuery = true)
    void stop(@Param("shopId") Long shopId, @Param("toppingId") Long toppingId);

    @Modifying
    @Query(value = "DELETE FROM shop_stopped_toppings WHERE shop_id = :shopId AND topping_id = :toppingId",
           nativeQuery = true)
    void unstop(@Param("shopId") Long shopId, @Param("toppingId") Long toppingId);

    @Modifying
    @Query(value = "DELETE FROM topping_incompatibilities", nativeQuery = true)
    void deleteAllIncompatibilities();
}

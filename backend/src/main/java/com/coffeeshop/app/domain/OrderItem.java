package com.coffeeshop.app.domain;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "order_items")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrderItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private Order order;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id", nullable = false)
    private Product product;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "status_id", nullable = false)
    private RefOrderStatus status;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
        name = "order_item_toppings",
        joinColumns = @JoinColumn(name = "order_item_id"),
        inverseJoinColumns = @JoinColumn(name = "topping_id")
    )
    @Builder.Default
    private Set<Topping> toppings = new HashSet<>();

    @Column(nullable = false)
    private int quantity;

    /** Counts towards the bonus card of the order's user. Fixed when the order is made. */
    @Column(name = "bonus_coffee", nullable = false)
    private boolean bonusCoffee;

    /** How many of {@link #quantity} are free by bonuses; {@link #price} already excludes them. */
    @Column(name = "free_quantity", nullable = false)
    private int freeQuantity;

    @Column(name = "rank_gift")
    private String rankGift;

    @Column(name = "gifted_product", nullable = false)
    private boolean giftedProduct;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal price;
}

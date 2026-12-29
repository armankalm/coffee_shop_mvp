package com.coffeeshop.app.dto.product;

import com.coffeeshop.app.domain.Product;

import java.math.BigDecimal;
import java.util.Set;
import java.util.stream.Collectors;

public class ProductDto {
    private Long id;
    private Long shopId;
    private String name;
    private String category;
    private String categoryNameRu;
    private BigDecimal basePrice;
    private boolean available;
    private String imagePath;
    private String description;
    private Set<ToppingDto> availableToppings;

    public ProductDto() {}

    /** Without the shop's stop list: every topping is reported as available. */
    public static ProductDto from(Product product) {
        return from(product, Set.of());
    }

    /** Stopped toppings stay in the list, marked unavailable, so that editing a product does not lose them. */
    public static ProductDto from(Product product, Set<Long> stoppedToppingIds) {
        ProductDto dto = new ProductDto();
        dto.id = product.getId();
        // getId() on a lazy proxy does not initialize it, so this costs no extra query.
        dto.shopId = product.getCoffeeShop() != null ? product.getCoffeeShop().getId() : null;
        dto.name = product.getName();
        dto.category = product.getCategory().getCode();
        dto.categoryNameRu = product.getCategory().getNameRu();
        dto.basePrice = product.getBasePrice();
        dto.available = product.isAvailable();
        dto.imagePath = product.getImagePath();
        dto.description = product.getDescription();
        dto.availableToppings = product.getAvailableToppings().stream()
                .map(topping -> ToppingDto.from(topping, stoppedToppingIds))
                .collect(Collectors.toSet());
        return dto;
    }

    public Long getId() { return id; }
    public Long getShopId() { return shopId; }
    public String getName() { return name; }
    public String getCategory() { return category; }
    public String getCategoryNameRu() { return categoryNameRu; }
    public BigDecimal getBasePrice() { return basePrice; }
    public boolean isAvailable() { return available; }
    public String getImagePath() { return imagePath; }
    public String getDescription() { return description; }
    public Set<ToppingDto> getAvailableToppings() { return availableToppings; }
}

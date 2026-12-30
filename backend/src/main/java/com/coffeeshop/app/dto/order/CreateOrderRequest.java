package com.coffeeshop.app.dto.order;

import jakarta.validation.Valid;
import com.coffeeshop.app.service.RankService.Perk;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public class CreateOrderRequest {

    @NotNull
    private Long shopId;

    @Size(max = 255)
    private String customerName;

    @NotEmpty
    @Valid
    @Size(max = 50, message = "Order cannot contain more than 50 items")
    private List<OrderItemRequest> items;

    /** Made by staff at the counter for a guest, not for the staff member. */
    private boolean atCounter;

    /** Bonus card number of the guest; only with {@link #atCounter}. */
    @Size(max = 20)
    private String loyaltyCode;

    /** How many coffees of this order to give for free by bonuses. */
    @Min(0)
    private int freeCoffees;

    @Valid
    private Perk rankDiscount;

    public Perk getRankDiscount() { return rankDiscount; }
    public void setRankDiscount(Perk rankDiscount) { this.rankDiscount = rankDiscount; }

    public boolean isAtCounter() { return atCounter; }
    public void setAtCounter(boolean atCounter) { this.atCounter = atCounter; }

    public String getLoyaltyCode() { return loyaltyCode; }
    public void setLoyaltyCode(String loyaltyCode) { this.loyaltyCode = loyaltyCode; }

    public int getFreeCoffees() { return freeCoffees; }
    public void setFreeCoffees(int freeCoffees) { this.freeCoffees = freeCoffees; }

    public Long getShopId() { return shopId; }
    public void setShopId(Long shopId) { this.shopId = shopId; }

    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }

    public List<OrderItemRequest> getItems() { return items; }
    public void setItems(List<OrderItemRequest> items) { this.items = items; }
}

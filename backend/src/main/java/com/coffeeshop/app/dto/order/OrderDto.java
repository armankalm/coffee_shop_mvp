package com.coffeeshop.app.dto.order;

import com.coffeeshop.app.domain.Order;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.stream.Collectors;

public class OrderDto {

    private Long id;
    private Long userId;
    private String customerName;
    private Long shopId;
    private String shopName;
    private Integer dailyNumber;
    private LocalDate orderDate;
    private String status;
    private String statusNameRu;
    private boolean atCounter;
    private BigDecimal total;
    private Integer rankPercent;
    private BigDecimal rankSavings;
    private String rankGift;
    private Instant createdAt;
    private List<OrderItemDto> items;

    public static OrderDto from(Order order) {
        OrderDto dto = new OrderDto();
        dto.id = order.getId();
        dto.userId = order.getUser().getId();
        dto.customerName = resolveCustomerName(order);
        dto.shopId = order.getShop().getId();
        dto.shopName = order.getShop().getName();
        dto.dailyNumber = order.getDailyNumber();
        dto.orderDate = order.getOrderDate();
        dto.status = order.getStatus().getCode();
        dto.statusNameRu = order.getStatus().getNameRu();
        dto.atCounter = order.isAtCounter();
        dto.total = order.getTotal();
        dto.rankPercent = order.getRankPercent();
        dto.rankSavings = order.getRankSavings();
        dto.rankGift = order.getRankGift();
        dto.createdAt = order.getCreatedAt();
        dto.items = order.getItems().stream()
                .map(OrderItemDto::from)
                .collect(Collectors.toList());
        return dto;
    }

    /**
     * Display name for the order: the walk-in guest name entered at the POS,
     * else the account holder's name, else "Гость".
     */
    public static String resolveCustomerName(Order order) {
        String guest = order.getCustomerName();
        if (guest != null && !guest.isBlank()) {
            return guest;
        }
        String accountName = order.getUser().getName();
        return (accountName != null && !accountName.isBlank()) ? accountName : "Гость";
    }

    public Long getId() { return id; }
    public Long getUserId() { return userId; }
    public String getCustomerName() { return customerName; }
    public Long getShopId() { return shopId; }
    public String getShopName() { return shopName; }
    public Integer getDailyNumber() { return dailyNumber; }
    public LocalDate getOrderDate() { return orderDate; }
    public String getStatus() { return status; }
    public String getStatusNameRu() { return statusNameRu; }
    public boolean isAtCounter() { return atCounter; }
    public BigDecimal getTotal() { return total; }
    public Integer getRankPercent() { return rankPercent; }
    public BigDecimal getRankSavings() { return rankSavings; }
    public String getRankGift() { return rankGift; }
    public Instant getCreatedAt() { return createdAt; }
    public List<OrderItemDto> getItems() { return items; }
}

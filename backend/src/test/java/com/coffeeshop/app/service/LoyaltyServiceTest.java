package com.coffeeshop.app.service;

import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.*;
import com.coffeeshop.app.dto.loyalty.LoyaltyTotals;
import com.coffeeshop.app.repository.OrderItemRepository;
import com.coffeeshop.app.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LoyaltyServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private OrderItemRepository orderItemRepository;
    @InjectMocks private LoyaltyService service;

    private User user;
    private Order order;

    @BeforeEach
    void setUp() {
        user = User.builder().id(1L).email("g@t.kz").loyaltyCode("0123456789").build();
        order = Order.builder().user(user).build();
    }

    private void totals(long paid, long free) {
        when(orderItemRepository.loyaltyTotals(1L)).thenReturn(new LoyaltyTotals(paid, 2, free));
    }

    private OrderItem item(String unitPrice, int quantity, boolean coffee) {
        OrderItem item = OrderItem.builder().quantity(quantity).bonusCoffee(coffee)
                .price(new BigDecimal(unitPrice).multiply(BigDecimal.valueOf(quantity))).build();
        order.getItems().add(item);
        return item;
    }

    private void assertCard(long paid, long free, long progress, long rewards) {
        when(userRepository.findByEmail("g@t.kz")).thenReturn(Optional.of(user));
        totals(paid, free);
        var card = service.myCard("g@t.kz");
        assertThat(card.progress()).isEqualTo(progress);
        assertThat(card.rewards()).isEqualTo(rewards);
        assertThat(card.goal()).isEqualTo(7);
        assertThat(card.pending()).isEqualTo(2);
    }

    @Test
    void sevenPaidCoffeesGiveTheEighthForFree() {
        assertCard(0, 0, 0, 0);
        assertCard(6, 0, 6, 0);
        assertCard(7, 0, 0, 1);
        assertCard(7, 1, 0, 0);
        assertCard(16, 1, 2, 1);
        assertCard(3, 1, 0, 0); // a completed order was cancelled after the reward had been spent
    }

    @Test
    void freeCoffeeIsTheMostExpensiveOne_andOtherItemsStayPaid() {
        totals(14, 0);
        OrderItem cheap = item("800.00", 1, true);
        OrderItem latte = item("1200.50", 3, true);
        OrderItem cake = item("5000.00", 1, false);

        service.applyFreeCoffees(order, 2);

        assertThat(latte.getFreeQuantity()).isEqualTo(2);
        assertThat(latte.getPrice()).isEqualByComparingTo("1200.50");
        assertThat(cheap.getPrice()).isEqualByComparingTo("800");
        assertThat(cake.getFreeQuantity()).isZero();
        assertThat(cake.getPrice()).isEqualByComparingTo("5000");
        InOrder calls = inOrder(userRepository, orderItemRepository);
        calls.verify(userRepository).lockById(1L);
        calls.verify(orderItemRepository).loyaltyTotals(1L);
    }

    @Test
    void cannotSpendMoreThanEarnedOrOrdered() {
        item("800.00", 2, true);
        assertThatThrownBy(() -> service.applyFreeCoffees(order, 3))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
        totals(13, 0);
        assertThatThrownBy(() -> service.applyFreeCoffees(order, 2))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT));
    }

    @Test
    void scanAcceptsSpacedNumbersAndRejectsBlockedAccounts() {
        when(userRepository.findByLoyaltyCode("0123456789")).thenReturn(Optional.of(user));
        totals(9, 0);
        var card = service.scan("012 345 6789");
        assertThat(card.customerName()).isEqualTo("Гость");
        assertThat(card.rewards()).isEqualTo(1);

        user.setBlockedAt(Instant.now());
        assertThatThrownBy(() -> service.scan("0123456789")).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.scan("1")).isInstanceOf(ApiException.class);
    }
}

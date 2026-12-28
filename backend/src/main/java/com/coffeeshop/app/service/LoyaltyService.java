package com.coffeeshop.app.service;

import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.Order;
import com.coffeeshop.app.domain.OrderItem;
import com.coffeeshop.app.domain.Product;
import com.coffeeshop.app.domain.User;
import com.coffeeshop.app.dto.loyalty.LoyaltyDtos.MyCard;
import com.coffeeshop.app.dto.loyalty.LoyaltyDtos.ScannedCard;
import com.coffeeshop.app.dto.loyalty.LoyaltyTotals;
import com.coffeeshop.app.repository.OrderItemRepository;
import com.coffeeshop.app.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import java.util.NoSuchElementException;

/**
 * Bonus programme: every {@value #COFFEES_PER_REWARD} paid coffees give one free. Each cup counts, not
 * each order, and all networks share one card. A coffee counts once its order is handed out; free ones
 * do not count. Nothing is stored but the order items, so a cancelled order returns its free coffees.
 */
@Service
@Transactional
public class LoyaltyService {

    static final int COFFEES_PER_REWARD = 7;
    private static final String COFFEE_CATEGORY = "COFFEE";

    private final UserRepository userRepository;
    private final OrderItemRepository orderItemRepository;

    public LoyaltyService(UserRepository userRepository, OrderItemRepository orderItemRepository) {
        this.userRepository = userRepository;
        this.orderItemRepository = orderItemRepository;
    }

    static boolean isCoffee(Product product) {
        return COFFEE_CATEGORY.equals(product.getCategory().getCode());
    }

    @Transactional(readOnly = true)
    public MyCard myCard(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new NoSuchElementException("User not found: " + email));
        LoyaltyTotals totals = orderItemRepository.loyaltyTotals(user.getId());
        long balance = balance(totals);
        return new MyCard(user.getLoyaltyCode(), COFFEES_PER_REWARD,
                balance % COFFEES_PER_REWARD, balance / COFFEES_PER_REWARD, totals.pending());
    }

    @Transactional(readOnly = true)
    public ScannedCard scan(String code) {
        User customer = findCustomer(code);
        long balance = balance(orderItemRepository.loyaltyTotals(customer.getId()));
        String name = customer.getName();
        return new ScannedCard(name != null && !name.isBlank() ? name : "Гость", COFFEES_PER_REWARD,
                balance % COFFEES_PER_REWARD, balance / COFFEES_PER_REWARD);
    }

    @Transactional(readOnly = true)
    public User findCustomer(String code) {
        User customer = userRepository.findByLoyaltyCode(code.replaceAll("\\D", ""))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Карта не найдена — проверьте номер"));
        if (customer.isAccessBlocked()) {
            throw ApiException.forbidden("Аккаунт гостя заблокирован");
        }
        return customer;
    }

    /** Makes the most expensive coffees of the order free, together with their toppings. */
    public void applyFreeCoffees(Order order, int count) {
        List<OrderItem> coffees = order.getItems().stream()
                .filter(OrderItem::isBonusCoffee)
                .sorted(Comparator.comparing(LoyaltyService::unitPrice).reversed())
                .toList();
        if (count > coffees.stream().mapToInt(OrderItem::getQuantity).sum()) {
            throw ApiException.badRequest("В заказе нет столько кофе, чтобы списать бонусы");
        }

        // Locked first and counted after: two simultaneous orders cannot spend the same reward.
        Long userId = order.getUser().getId();
        userRepository.lockById(userId);
        long rewards = balance(orderItemRepository.loyaltyTotals(userId)) / COFFEES_PER_REWARD;
        if (count > rewards) {
            throw new ApiException(HttpStatus.CONFLICT, "Бонусов не хватает: доступно бесплатных кофе — " + rewards);
        }

        int left = count;
        for (OrderItem item : coffees) {
            int free = Math.min(left, item.getQuantity());
            BigDecimal unitPrice = unitPrice(item);
            item.setFreeQuantity(free);
            item.setPrice(unitPrice.multiply(BigDecimal.valueOf(item.getQuantity() - free)));
            left -= free;
        }
    }

    private static BigDecimal unitPrice(OrderItem item) {
        return item.getPrice().divide(BigDecimal.valueOf(item.getQuantity()));
    }

    /** Never negative: staff may cancel an order whose coffees were already spent. */
    private static long balance(LoyaltyTotals totals) {
        return Math.max(0, totals.paid() - totals.free() * COFFEES_PER_REWARD);
    }
}

package com.coffeeshop.app.service;

import com.coffeeshop.app.config.AccessDeniedException;
import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.*;
import com.coffeeshop.app.dto.order.CreateOrderRequest;
import com.coffeeshop.app.dto.order.OrderDto;
import com.coffeeshop.app.dto.order.OrderItemRequest;
import com.coffeeshop.app.repository.*;
import com.coffeeshop.app.service.board.OrderStatusChangedEvent;
import com.coffeeshop.app.service.print.NewOrderEvent;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional
public class OrderService {

    private final OrderRepository orderRepository;
    private final UserRepository userRepository;
    private final CoffeeShopRepository coffeeShopRepository;
    private final ProductRepository productRepository;
    private final ToppingRepository toppingRepository;
    private final ToppingService toppingService;
    private final ApplicationEventPublisher eventPublisher;
    private final RefOrderStatusRepository refOrderStatusRepository;
    private final OrderDailyCounterRepository orderDailyCounterRepository;
    private final LoyaltyService loyaltyService;
    private final RankService ranks;
    private final ZoneId businessZone;

    public OrderService(OrderRepository orderRepository,
                        UserRepository userRepository,
                        CoffeeShopRepository coffeeShopRepository,
                        ProductRepository productRepository,
                        ToppingRepository toppingRepository,
                        ToppingService toppingService,
                        ApplicationEventPublisher eventPublisher,
                        RefOrderStatusRepository refOrderStatusRepository,
                        OrderDailyCounterRepository orderDailyCounterRepository,
                        LoyaltyService loyaltyService,
                        RankService ranks,
                        @Value("${app.order.timezone:Asia/Almaty}") String businessZoneId) {
        this.orderRepository = orderRepository;
        this.userRepository = userRepository;
        this.coffeeShopRepository = coffeeShopRepository;
        this.productRepository = productRepository;
        this.toppingRepository = toppingRepository;
        this.toppingService = toppingService;
        this.eventPublisher = eventPublisher;
        this.refOrderStatusRepository = refOrderStatusRepository;
        this.orderDailyCounterRepository = orderDailyCounterRepository;
        this.loyaltyService = loyaltyService;
        this.ranks = ranks;
        this.businessZone = ZoneId.of(businessZoneId);
    }

    public OrderDto createOrder(String userEmail, CreateOrderRequest request) {
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new NoSuchElementException("User not found: " + userEmail));

        CoffeeShop shop = coffeeShopRepository.findByIdWithDetails(request.getShopId())
                .orElseThrow(() -> new NoSuchElementException("Coffee shop not found: " + request.getShopId()));

        if (!ShopAccess.isServed(shop)) {
            throw new IllegalStateException("Coffee shop is not accepting orders: " + shop.getName());
        }
        // Working hours limit customers only: staff at the counter may still serve a late guest.
        boolean accepting = request.isAtCounter()
                ? "OPEN".equals(shop.getStatus().getCode())
                : shop.isOpenAt(LocalTime.now(businessZone));
        if (!accepting) {
            throw new ApiException(HttpStatus.CONFLICT, "Кофейня сейчас закрыта и не принимает заказы");
        }

        // At the counter the order belongs to the guest whose card was scanned; without a card it
        // stays with the staff member and earns no bonuses.
        String loyaltyCode = request.getLoyaltyCode();
        boolean hasCard = loyaltyCode != null && !loyaltyCode.isBlank();
        if (request.isAtCounter()) {
            if (!ShopAccess.accessibleShopIds(user, coffeeShopRepository).contains(shop.getId())) {
                throw new AccessDeniedException("Shop " + shop.getId() + " is not accessible for " + userEmail);
            }
            if (hasCard) {
                user = loyaltyService.findCustomer(loyaltyCode);
            }
        } else if (hasCard) {
            throw new IllegalArgumentException("A bonus card can only be scanned at the counter");
        }
        boolean earnsBonuses = !request.isAtCounter() || hasCard;

        RefOrderStatus newStatus = refOrderStatusRepository.findByCode("NEW")
                .orElseThrow(() -> new NoSuchElementException("Order status NEW not found in reference table"));

        // Per-shop daily order number, reset at local midnight (app.order.timezone).
        LocalDate orderDate = LocalDate.now(businessZone);
        int dailyNumber = orderDailyCounterRepository.nextNumber(shop.getId(), orderDate);

        String customerName = request.getCustomerName();
        Order order = Order.builder()
                .user(user)
                .shop(shop)
                .status(newStatus)
                .customerName(customerName != null && !customerName.isBlank() ? customerName.trim() : null)
                .dailyNumber(dailyNumber)
                .orderDate(orderDate)
                .atCounter(request.isAtCounter())
                .anonymousCounter(!earnsBonuses)
                .total(BigDecimal.ZERO)
                .build();

        for (OrderItemRequest itemRequest : request.getItems()) {
            Product product = productRepository.findByIdWithToppings(itemRequest.getProductId())
                    .orElseThrow(() -> new NoSuchElementException("Product not found: " + itemRequest.getProductId()));

            if (!product.isAvailable()) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "«" + product.getName() + "» закончился. Уберите его из заказа.");
            }

            if (!product.getCoffeeShop().getId().equals(shop.getId())) {
                throw new ApiException(HttpStatus.CONFLICT,
                        "«" + product.getName() + "» из другой кофейни. Уберите его из заказа.");
            }

            Set<Long> toppingIds = itemRequest.getToppingIds() != null ? itemRequest.getToppingIds() : new HashSet<>();

            Set<Topping> toppings = new HashSet<>();
            if (!toppingIds.isEmpty()) {
                toppings = new HashSet<>(toppingRepository.findAllByIdWithIncompatibilities(toppingIds));
                if (toppings.size() != toppingIds.size()) {
                    throw new IllegalArgumentException("One or more toppings not found");
                }
                toppingService.validateCompatibility(toppingIds);
                Set<Long> allowedIds = product.getAvailableToppings().stream()
                        .map(Topping::getId)
                        .collect(Collectors.toSet());
                for (Topping t : toppings) {
                    if (!allowedIds.contains(t.getId())) {
                        throw new IllegalArgumentException(
                                "Topping '" + t.getName() + "' is not available for product '" + product.getName() + "'");
                    }
                }
                Set<Long> stoppedIds = toppingRepository.findStoppedIds(shop.getId());
                for (Topping t : toppings) {
                    if (stoppedIds.contains(t.getId())) {
                        throw new ApiException(HttpStatus.CONFLICT, "Добавка «" + t.getName()
                                + "» закончилась. Измените «" + product.getName() + "» в корзине.");
                    }
                }
            }

            BigDecimal toppingPrice = toppings.stream()
                    .map(Topping::getPrice)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            BigDecimal itemPrice = product.getBasePrice().add(toppingPrice)
                    .multiply(BigDecimal.valueOf(itemRequest.getQuantity()));

            OrderItem orderItem = OrderItem.builder()
                    .order(order)
                    .product(product)
                    .status(newStatus)
                    .toppings(toppings)
                    .quantity(itemRequest.getQuantity())
                    .price(itemPrice)
                    .bonusCoffee(earnsBonuses && LoyaltyService.isCoffee(product))
                    .build();

            order.getItems().add(orderItem);
        }

        if (request.getFreeCoffees() > 0) {
            loyaltyService.applyFreeCoffees(order, request.getFreeCoffees());
        }
        order.setTotal(order.getItems().stream().map(OrderItem::getPrice).reduce(BigDecimal.ZERO, BigDecimal::add));
        RankService.Perk choice = request.getRankDiscount();
        String period = choice == null ? null : ranks.applyDiscount(order, choice);
        Order saved = orderRepository.save(order);
        if (choice != null) ranks.recordDiscount(saved, choice, period);
        eventPublisher.publishEvent(new NewOrderEvent(this, saved.getId()));
        // Notify the shop's live pickup board and any customer tracking this order.
        // Covers both POS (/staff/pos) and customer-placed orders — the path is shared.
        eventPublisher.publishEvent(new OrderStatusChangedEvent(this, shop.getId(), saved.getId()));
        Order withDetails = orderRepository.findByIdWithDetails(saved.getId())
                .orElseThrow(() -> new NoSuchElementException("Order not found after save: " + saved.getId()));
        return OrderDto.from(withDetails);
    }

    @Transactional(readOnly = true)
    public List<OrderDto> getUserOrders(String userEmail) {
        User user = userRepository.findByEmailWithRole(userEmail)
                .orElseThrow(() -> new NoSuchElementException("User not found: " + userEmail));
        return orderRepository.findByUserIdWithDetailsOrderByCreatedAtDesc(user.getId()).stream()
                .map(OrderDto::from)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public OrderDto getOrderById(String userEmail, Long orderId) {
        Order order = orderRepository.findByIdWithDetails(orderId)
                .orElseThrow(() -> new NoSuchElementException("Order not found: " + orderId));

        // Customers see their own orders, staff also those of the shops they work in.
        User user = userRepository.findByEmailWithRole(userEmail)
                .orElseThrow(() -> new NoSuchElementException("User not found: " + userEmail));

        if (!order.getUser().getId().equals(user.getId())
                && !ShopAccess.accessibleShopIds(user, coffeeShopRepository).contains(order.getShop().getId())) {
            throw new AccessDeniedException("Access denied to order: " + orderId);
        }

        return OrderDto.from(order);
    }

    public OrderDto cancelOrder(String userEmail, Long orderId) {
        Order order = orderRepository.findByIdWithDetails(orderId)
                .orElseThrow(() -> new NoSuchElementException("Order not found: " + orderId));

        User user = userRepository.findByEmailWithRole(userEmail)
                .orElseThrow(() -> new NoSuchElementException("User not found: " + userEmail));

        if (!order.getUser().getId().equals(user.getId())) {
            throw new AccessDeniedException("Access denied to order: " + orderId);
        }

        String statusCode = order.getStatus().getCode();
        if (!"NEW".equals(statusCode)) {
            throw new IllegalStateException("Cannot cancel order in status: " + statusCode);
        }
        if (order.isAtCounter()) {
            throw ApiException.forbidden("Заказ оформлен на кассе — отменить его может только бариста");
        }
        // The order stays NEW until its last item is started, so check the items as well.
        if (order.getItems().stream().anyMatch(item -> !"NEW".equals(item.getStatus().getCode()))) {
            throw new IllegalStateException("Cannot cancel order that is already being prepared: " + orderId);
        }

        RefOrderStatus cancelledStatus = refOrderStatusRepository.findByCode("CANCELLED")
                .orElseThrow(() -> new NoSuchElementException("Order status CANCELLED not found in reference table"));
        order.setStatus(cancelledStatus);
        // Takes the items off the kitchen board, so a cancelled order is not prepared.
        order.getItems().forEach(item -> item.setStatus(cancelledStatus));
        OrderDto result = OrderDto.from(orderRepository.save(order));
        eventPublisher.publishEvent(new OrderStatusChangedEvent(this, order.getShop().getId(), order.getId()));
        return result;
    }
}

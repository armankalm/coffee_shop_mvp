package com.coffeeshop.app.service;

import com.coffeeshop.app.config.AccessDeniedException;
import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.*;
import com.coffeeshop.app.dto.order.CreateOrderRequest;
import com.coffeeshop.app.dto.order.OrderDto;
import com.coffeeshop.app.dto.order.OrderItemRequest;
import com.coffeeshop.app.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.Set;

import org.mockito.ArgumentCaptor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderServiceTest {

    @Mock private OrderRepository orderRepository;
    @Mock private UserRepository userRepository;
    @Mock private CoffeeShopRepository coffeeShopRepository;
    @Mock private ProductRepository productRepository;
    @Mock private ToppingRepository toppingRepository;
    @Mock private ToppingService toppingService;
    @Mock private ApplicationEventPublisher eventPublisher;
    @Mock private RefOrderStatusRepository refOrderStatusRepository;
    @Mock private OrderDailyCounterRepository orderDailyCounterRepository;

    @Mock private LoyaltyService loyaltyService;
    @Mock private RankService ranks;

    private OrderService orderService;

    private RefUserRole userRole;
    private RefShopStatus openStatus;
    private RefShopStatus closedStatus;
    private RefOrderStatus newStatus;
    private RefOrderStatus cancelledStatus;
    private RefOrderStatus completedStatus;
    private RefOrderStatus inProgressStatus;
    private RefProductCategory coffeeCategory;
    private RefToppingType extrasType;

    private User user;
    private CoffeeShop shop;
    private Product product;

    @BeforeEach
    void setUp() {
        userRole = RefUserRole.builder().id(1L).code("USER").nameRu("Пользователь").nameEn("User").build();
        openStatus = RefShopStatus.builder().id(1L).code("OPEN").nameRu("Открыто").nameEn("Open").build();
        closedStatus = RefShopStatus.builder().id(2L).code("CLOSED").nameRu("Закрыто").nameEn("Closed").build();
        newStatus = RefOrderStatus.builder().id(1L).code("NEW").nameRu("Новый").nameEn("New").build();
        cancelledStatus = RefOrderStatus.builder().id(5L).code("CANCELLED").nameRu("Отменён").nameEn("Cancelled").build();
        completedStatus = RefOrderStatus.builder().id(4L).code("COMPLETED").nameRu("Завершён").nameEn("Completed").build();
        inProgressStatus = RefOrderStatus.builder().id(2L).code("IN_PROGRESS").nameRu("В работе").nameEn("In Progress").build();
        coffeeCategory = RefProductCategory.builder().id(1L).code("COFFEE").nameRu("Кофе").nameEn("Coffee").build();
        extrasType = RefToppingType.builder().id(4L).code("EXTRAS").nameRu("Добавки").nameEn("Extras").build();

        user = User.builder().id(1L).email("test@example.com").role(userRole).build();
        City almatyCity = City.builder().id(1L).name("Almaty").active(true).build();
        shop = CoffeeShop.builder().id(1L).company(Company.builder().id(1L).name("Network").build()).name("Test Shop").city(almatyCity)
                .address("123 St").status(openStatus).build();
        product = Product.builder().id(1L).name("Latte").category(coffeeCategory)
                .basePrice(BigDecimal.valueOf(500)).available(true).coffeeShop(shop).build();

        orderService = new OrderService(orderRepository, userRepository, coffeeShopRepository,
                productRepository, toppingRepository, toppingService, eventPublisher,
                refOrderStatusRepository, orderDailyCounterRepository, loyaltyService, ranks, "Asia/Almaty");
    }

    @Test
    void createOrder_validRequest_returnsOrderDto() {
        OrderItemRequest itemRequest = new OrderItemRequest();
        itemRequest.setProductId(1L);
        itemRequest.setQuantity(2);

        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);
        request.setItems(List.of(itemRequest));

        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));
        when(refOrderStatusRepository.findByCode("NEW")).thenReturn(Optional.of(newStatus));
        when(orderDailyCounterRepository.nextNumber(eq(1L), any())).thenReturn(7);

        Order savedOrder = Order.builder()
                .id(1L).user(user).shop(shop)
                .status(newStatus)
                .total(BigDecimal.valueOf(1000))
                .build();
        when(orderRepository.save(any(Order.class))).thenReturn(savedOrder);
        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(savedOrder));

        OrderDto result = orderService.createOrder("test@example.com", request);

        assertThat(result).isNotNull();
        assertThat(result.getStatus()).isEqualTo("NEW");

        // The order persisted must carry the per-shop daily number and its local date.
        ArgumentCaptor<Order> orderCaptor = ArgumentCaptor.forClass(Order.class);
        verify(orderRepository).save(orderCaptor.capture());
        assertThat(orderCaptor.getValue().getDailyNumber()).isEqualTo(7);
        assertThat(orderCaptor.getValue().getOrderDate()).isNotNull();
        verify(eventPublisher).publishEvent(any(com.coffeeshop.app.service.print.NewOrderEvent.class));

        // Creating an order must notify the live board / order tracking with the shop and order ids.
        ArgumentCaptor<com.coffeeshop.app.service.board.OrderStatusChangedEvent> boardEvent =
                ArgumentCaptor.forClass(com.coffeeshop.app.service.board.OrderStatusChangedEvent.class);
        verify(eventPublisher).publishEvent(boardEvent.capture());
        assertThat(boardEvent.getValue().getShopId()).isEqualTo(1L);
        assertThat(boardEvent.getValue().getOrderId()).isEqualTo(1L);
    }

    @Test
    void createOrder_shopNotFound_throwsNoSuchElement() {
        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(99L);
        request.setItems(List.of(new OrderItemRequest()));

        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> orderService.createOrder("test@example.com", request))
                .isInstanceOf(NoSuchElementException.class)
                .hasMessageContaining("99");
    }

    @Test
    void createOrder_closedShop_isRejected() {
        shop.setStatus(closedStatus);
        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);
        request.setItems(List.of(new OrderItemRequest()));

        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));

        assertThatThrownBy(() -> orderService.createOrder("test@example.com", request))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("закрыта");
    }

    /** Working hours that start in an hour, whatever the time is now. */
    private void closeUntilLater() {
        LocalTime now = LocalTime.now(ZoneId.of("Asia/Almaty"));
        shop.setOpensAt(now.plusHours(1));
        shop.setClosesAt(now.plusHours(2));
    }

    @Test
    void createOrder_outsideWorkingHours_isRejected() {
        closeUntilLater();
        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);
        request.setItems(List.of(new OrderItemRequest()));
        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));

        assertThatThrownBy(() -> orderService.createOrder("test@example.com", request))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("закрыта");
        verifyNoInteractions(orderRepository);
    }

    @Test
    void createOrder_outsideWorkingHours_isAllowedAtTheCounter() {
        closeUntilLater();
        user.setRole(RefUserRole.builder().code("BARISTA").build());
        user.setCompany(shop.getCompany());
        user.setAllNetworkShops(true);
        OrderItemRequest item = new OrderItemRequest();
        item.setProductId(1L);
        item.setQuantity(1);
        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);
        request.setAtCounter(true);
        request.setItems(List.of(item));
        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));
        when(coffeeShopRepository.findByCompanyWithDetails(1L)).thenReturn(List.of(shop));
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));
        when(refOrderStatusRepository.findByCode("NEW")).thenReturn(Optional.of(newStatus));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> {
            Order order = inv.getArgument(0);
            order.setId(1L);
            when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
            return order;
        });

        assertThat(orderService.createOrder("test@example.com", request).getStatus()).isEqualTo("NEW");
    }

    @Test
    void createOrder_unavailableProduct_isRejectedByName() {
        product.setAvailable(false);

        OrderItemRequest itemRequest = new OrderItemRequest();
        itemRequest.setProductId(1L);
        itemRequest.setQuantity(1);

        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);
        request.setItems(List.of(itemRequest));

        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));
        when(refOrderStatusRepository.findByCode("NEW")).thenReturn(Optional.of(newStatus));

        assertThatThrownBy(() -> orderService.createOrder("test@example.com", request))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Latte");
    }

    @Test
    void createOrder_productFromWrongShop_isRejectedByName() {
        City otherCity = City.builder().id(2L).name("Astana").active(true).build();
        CoffeeShop otherShop = CoffeeShop.builder().id(2L).company(Company.builder().id(1L).name("Network").build()).name("Other Shop").city(otherCity)
                .address("456 St").status(openStatus).build();
        product.setCoffeeShop(otherShop);

        OrderItemRequest itemRequest = new OrderItemRequest();
        itemRequest.setProductId(1L);
        itemRequest.setQuantity(1);

        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);
        request.setItems(List.of(itemRequest));

        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));
        when(refOrderStatusRepository.findByCode("NEW")).thenReturn(Optional.of(newStatus));

        assertThatThrownBy(() -> orderService.createOrder("test@example.com", request))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("«Latte» из другой кофейни");
    }

    @Test
    void createOrder_calculatesCorrectTotal() {
        Topping topping = Topping.builder().id(1L).name("Extra Shot")
                .type(extrasType).price(BigDecimal.valueOf(100)).build();
        product = Product.builder().id(1L).name("Latte").category(coffeeCategory)
                .basePrice(BigDecimal.valueOf(500)).available(true)
                .coffeeShop(shop).availableToppings(Set.of(topping)).build();

        OrderItemRequest itemRequest = new OrderItemRequest();
        itemRequest.setProductId(1L);
        itemRequest.setToppingIds(Set.of(1L));
        itemRequest.setQuantity(2);

        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);
        request.setItems(List.of(itemRequest));

        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));
        when(toppingRepository.findAllByIdWithIncompatibilities(Set.of(1L))).thenReturn(List.of(topping));
        when(refOrderStatusRepository.findByCode("NEW")).thenReturn(Optional.of(newStatus));

        ArgumentCaptor<Order> orderCaptor = ArgumentCaptor.forClass(Order.class);
        Order savedOrder = Order.builder()
                .id(1L).user(user).shop(shop)
                .status(newStatus)
                .total(BigDecimal.valueOf(1200)) // (500 + 100) * 2
                .build();
        when(orderRepository.save(orderCaptor.capture())).thenReturn(savedOrder);
        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(savedOrder));

        OrderDto result = orderService.createOrder("test@example.com", request);

        assertThat(result.getTotal()).isEqualByComparingTo(BigDecimal.valueOf(1200));
        assertThat(orderCaptor.getValue().getTotal()).isEqualByComparingTo(BigDecimal.valueOf(1200));
        verify(eventPublisher).publishEvent(any(com.coffeeshop.app.service.print.NewOrderEvent.class));
    }

    @Test
    void createOrder_toppingNotAvailableForProduct_throwsIllegalArgument() {
        Topping allowedTopping = Topping.builder().id(1L).name("Extra Shot")
                .type(extrasType).price(BigDecimal.valueOf(100)).build();
        Topping disallowedTopping = Topping.builder().id(2L).name("Soy Milk")
                .type(extrasType).price(BigDecimal.valueOf(120)).build();

        product = Product.builder().id(1L).name("Lemonade").category(coffeeCategory)
                .basePrice(BigDecimal.valueOf(800)).available(true)
                .coffeeShop(shop).availableToppings(Set.of(allowedTopping)).build();

        OrderItemRequest itemRequest = new OrderItemRequest();
        itemRequest.setProductId(1L);
        itemRequest.setToppingIds(Set.of(2L));
        itemRequest.setQuantity(1);

        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);
        request.setItems(List.of(itemRequest));

        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));
        when(toppingRepository.findAllByIdWithIncompatibilities(Set.of(2L))).thenReturn(List.of(disallowedTopping));
        when(refOrderStatusRepository.findByCode("NEW")).thenReturn(Optional.of(newStatus));

        assertThatThrownBy(() -> orderService.createOrder("test@example.com", request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("not available for product");
    }

    @Test
    void createOrder_toppingStoppedInThisShop_isRejectedByName() {
        Topping oat = Topping.builder().id(1L).name("Oat Milk").type(extrasType).price(BigDecimal.TEN).build();
        product.setAvailableToppings(Set.of(oat));
        OrderItemRequest item = new OrderItemRequest();
        item.setProductId(1L);
        item.setToppingIds(Set.of(1L));
        item.setQuantity(1);
        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);
        request.setItems(List.of(item));
        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));
        when(toppingRepository.findAllByIdWithIncompatibilities(Set.of(1L))).thenReturn(List.of(oat));
        when(toppingRepository.findStoppedIds(1L)).thenReturn(Set.of(1L));
        when(refOrderStatusRepository.findByCode("NEW")).thenReturn(Optional.of(newStatus));

        assertThatThrownBy(() -> orderService.createOrder("test@example.com", request))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Oat Milk");
        verify(orderRepository, never()).save(any());
    }

    @Test
    void getUserOrders_returnsUserOrders() {
        when(userRepository.findByEmailWithRole("test@example.com")).thenReturn(Optional.of(user));
        Order order = Order.builder().id(1L).user(user).shop(shop)
                .status(newStatus).total(BigDecimal.valueOf(500)).build();
        when(orderRepository.findByUserIdWithDetailsOrderByCreatedAtDesc(1L)).thenReturn(List.of(order));

        List<OrderDto> result = orderService.getUserOrders("test@example.com");

        assertThat(result).hasSize(1);
    }

    @Test
    void cancelOrder_newOrder_setsStatusCancelled() {
        Order order = Order.builder().id(1L).user(user).shop(shop)
                .status(newStatus).total(BigDecimal.valueOf(500)).build();

        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(userRepository.findByEmailWithRole("test@example.com")).thenReturn(Optional.of(user));
        when(refOrderStatusRepository.findByCode("CANCELLED")).thenReturn(Optional.of(cancelledStatus));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        OrderDto result = orderService.cancelOrder("test@example.com", 1L);

        assertThat(result.getStatus()).isEqualTo("CANCELLED");
    }

    @Test
    void cancelOrder_completedOrder_throwsIllegalState() {
        Order order = Order.builder().id(1L).user(user).shop(shop)
                .status(completedStatus).total(BigDecimal.valueOf(500)).build();

        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(userRepository.findByEmailWithRole("test@example.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> orderService.cancelOrder("test@example.com", 1L))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void cancelOrder_userCancelsOtherUsersOrder_throwsAccessDenied() {
        User otherUser = User.builder().id(2L).email("other@example.com").role(userRole).build();
        Order order = Order.builder().id(1L).user(otherUser).shop(shop)
                .status(newStatus).total(BigDecimal.valueOf(500)).build();

        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(userRepository.findByEmailWithRole("test@example.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> orderService.cancelOrder("test@example.com", 1L))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("Access denied");
    }

    @Test
    void cancelOrder_inProgressOrder_throwsIllegalState() {
        Order order = Order.builder().id(1L).user(user).shop(shop)
                .status(inProgressStatus).total(BigDecimal.valueOf(500)).build();

        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(userRepository.findByEmailWithRole("test@example.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> orderService.cancelOrder("test@example.com", 1L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Cannot cancel order in status");
    }

    @Test
    void getOrderById_otherUsersOrder_throwsAccessDenied() {
        User otherUser = User.builder().id(2L).email("other@example.com").role(userRole).build();
        Order order = Order.builder().id(1L).user(otherUser).shop(shop)
                .status(newStatus).total(BigDecimal.valueOf(500)).build();

        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(userRepository.findByEmailWithRole("test@example.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> orderService.getOrderById("test@example.com", 1L))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("Access denied");
    }

    @Test
    void getOrderById_superAdminCanSeeAnyOrder() {
        RefUserRole adminRole = RefUserRole.builder().id(5L).code("SUPER_ADMIN").nameRu("Администратор").nameEn("Admin").build();
        User admin = User.builder().id(2L).email("admin@example.com").role(adminRole).build();
        Order order = Order.builder().id(1L).user(user).shop(shop)
                .status(newStatus).total(BigDecimal.valueOf(500)).build();

        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(userRepository.findByEmailWithRole("admin@example.com")).thenReturn(Optional.of(admin));
        when(coffeeShopRepository.findAllWithCompany()).thenReturn(List.of(shop));

        OrderDto result = orderService.getOrderById("admin@example.com", 1L);

        assertThat(result).isNotNull();
        assertThat(result.getId()).isEqualTo(1L);
    }

    @Test
    void getOrderById_staffOfAnotherNetwork_throwsAccessDenied() {
        RefUserRole role = RefUserRole.builder().id(3L).code("MANAGER").nameRu("Менеджер").nameEn("Manager").build();
        User stranger = User.builder().id(2L).email("m@example.com").role(role).allNetworkShops(true)
                .company(Company.builder().id(2L).name("Other").build()).build();
        Order order = Order.builder().id(1L).user(user).shop(shop)
                .status(newStatus).total(BigDecimal.valueOf(500)).build();
        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(userRepository.findByEmailWithRole("m@example.com")).thenReturn(Optional.of(stranger));
        when(coffeeShopRepository.findByCompanyWithDetails(2L)).thenReturn(List.of());

        assertThatThrownBy(() -> orderService.getOrderById("m@example.com", 1L))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void createOrder_shopOfBlockedNetwork_isRejected() {
        shop.getCompany().setBlockedAt(java.time.Instant.now());
        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));
        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);

        assertThatThrownBy(() -> orderService.createOrder("test@example.com", request))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void cancelOrder_itemAlreadyStarted_isRejected() {
        Order order = Order.builder().id(1L).user(user).shop(shop)
                .status(newStatus).total(BigDecimal.valueOf(500)).build();
        order.getItems().add(OrderItem.builder().id(1L).order(order).product(product).status(newStatus)
                .quantity(1).price(BigDecimal.valueOf(500)).build());
        order.getItems().add(OrderItem.builder().id(2L).order(order).product(product).status(completedStatus)
                .quantity(1).freeQuantity(1).price(BigDecimal.ZERO).build());
        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(userRepository.findByEmailWithRole("test@example.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> orderService.cancelOrder("test@example.com", 1L))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void cancelOrder_takesItemsOffTheKitchenBoard() {
        Order order = Order.builder().id(1L).user(user).shop(shop)
                .status(newStatus).total(BigDecimal.valueOf(500)).build();
        OrderItem item = OrderItem.builder().id(1L).order(order).product(product).status(newStatus)
                .quantity(1).price(BigDecimal.valueOf(500)).build();
        order.getItems().add(item);
        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(userRepository.findByEmailWithRole("test@example.com")).thenReturn(Optional.of(user));
        when(refOrderStatusRepository.findByCode("CANCELLED")).thenReturn(Optional.of(cancelledStatus));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        orderService.cancelOrder("test@example.com", 1L);

        assertThat(item.getStatus()).isEqualTo(cancelledStatus);
        verify(eventPublisher).publishEvent(any(com.coffeeshop.app.service.board.OrderStatusChangedEvent.class));
    }

    @Test
    void cancelOrder_madeAtTheCounter_isRejectedForTheCustomer() {
        Order order = Order.builder().id(1L).user(user).shop(shop).atCounter(true)
                .status(newStatus).total(BigDecimal.valueOf(500)).build();
        when(orderRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(order));
        when(userRepository.findByEmailWithRole("test@example.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> orderService.cancelOrder("test@example.com", 1L))
                .isInstanceOf(com.coffeeshop.app.config.ApiException.class);
    }

    @Test
    void createOrder_customerCannotPassForTheCounter() {
        CreateOrderRequest request = new CreateOrderRequest();
        request.setShopId(1L);
        request.setAtCounter(true);
        request.setLoyaltyCode("0000000001");
        request.setItems(List.of(new OrderItemRequest()));
        when(userRepository.findByEmail("test@example.com")).thenReturn(Optional.of(user));
        when(coffeeShopRepository.findByIdWithDetails(1L)).thenReturn(Optional.of(shop));

        assertThatThrownBy(() -> orderService.createOrder("test@example.com", request))
                .isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(loyaltyService);
    }
}

package com.coffeeshop.app.controller;

import com.coffeeshop.app.service.audit.Audited;
import com.coffeeshop.app.service.audit.Audited.Target;
import com.coffeeshop.app.domain.Company;
import com.coffeeshop.app.dto.admin.*;
import com.coffeeshop.app.dto.order.OrderDto;
import com.coffeeshop.app.dto.order.OrderItemBoardDto;
import com.coffeeshop.app.dto.product.ProductDto;
import com.coffeeshop.app.dto.product.ToppingDto;
import com.coffeeshop.app.dto.shop.CityDto;
import com.coffeeshop.app.dto.shop.CoffeeShopDto;
import com.coffeeshop.app.service.AdminService;
import com.coffeeshop.app.service.CityService;
import com.coffeeshop.app.service.NetworkAccessGuard;
import com.coffeeshop.app.service.board.KitchenBoardSseService;
import com.coffeeshop.app.service.board.OrderBoardSseService;
import org.springframework.http.MediaType;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasAnyRole('BARISTA', 'MANAGER', 'ADMIN')")
public class AdminController {

    private final AdminService adminService;
    private final CityService cityService;
    private final NetworkAccessGuard networkAccess;
    private final OrderBoardSseService orderBoardSseService;
    private final KitchenBoardSseService kitchenBoardSseService;

    public AdminController(AdminService adminService,
                           CityService cityService,
                           NetworkAccessGuard networkAccess,
                           OrderBoardSseService orderBoardSseService,
                           KitchenBoardSseService kitchenBoardSseService) {
        this.adminService = adminService;
        this.cityService = cityService;
        this.networkAccess = networkAccess;
        this.orderBoardSseService = orderBoardSseService;
        this.kitchenBoardSseService = kitchenBoardSseService;
    }

    @GetMapping("/orders")
    public ResponseEntity<List<OrderDto>> getAllOrders(
            Authentication authentication,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "shopId", required = false) Long shopId) {
        return ResponseEntity.ok(adminService.getAllOrders(authentication.getName(), status, shopId));
    }

    @GetMapping("/orders/{id}")
    public ResponseEntity<OrderDto> getOrderById(
            Authentication authentication,
            @PathVariable("id") Long id) {
        return ResponseEntity.ok(adminService.getOrderById(authentication.getName(), id));
    }

    @PatchMapping("/orders/{id}/status")
    public ResponseEntity<OrderDto> updateOrderStatus(
            Authentication authentication,
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateOrderStatusRequest request) {
        return ResponseEntity.ok(adminService.updateOrderStatus(authentication.getName(), id, request.getStatusCode()));
    }

    @GetMapping("/order-items")
    public ResponseEntity<List<OrderItemBoardDto>> getOrderItems(
            Authentication authentication,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "shopId", required = false) Long shopId) {
        return ResponseEntity.ok(adminService.getOrderItems(authentication.getName(), status, shopId));
    }

    @PatchMapping("/order-items/{id}/status")
    public ResponseEntity<OrderItemBoardDto> updateOrderItemStatus(
            Authentication authentication,
            @PathVariable("id") Long id,
            @Valid @RequestBody UpdateOrderItemStatusRequest request) {
        return ResponseEntity.ok(
                adminService.updateOrderItemStatus(authentication.getName(), id, request.getStatusCode()));
    }

    /**
     * Live pickup board (SSE). Emits a "board" event with the current
     * IN_PROGRESS + READY orders on subscribe and on every status change.
     * The access token is passed as a query parameter because the browser
     * EventSource API cannot send an Authorization header.
     */
    @GetMapping(value = "/orders/board/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamOrderBoard(
            Authentication authentication,
            @RequestParam(name = "shopId") Long shopId) {
        adminService.assertAssignedToShop(authentication.getName(), shopId);
        return orderBoardSseService.subscribe(shopId);
    }

    /**
     * Live kitchen board (SSE): streams the shop's order items and re-pushes the
     * full list on every status change, so staff see new POS/customer orders
     * appear without reloading.
     */
    @GetMapping(value = "/order-items/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamKitchenBoard(
            Authentication authentication,
            @RequestParam(name = "shopId") Long shopId) {
        adminService.assertAssignedToShop(authentication.getName(), shopId);
        return kitchenBoardSseService.subscribe(shopId);
    }

    @PostMapping("/shops")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Audited(value = "Создание кофейни", target = Target.SHOP)
    public ResponseEntity<CoffeeShopDto> createShop(
            Authentication authentication,
            @Valid @RequestBody CreateShopRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminService.createShop(request, networkAccess.companyOf(authentication.getName())));
    }

    @PutMapping("/shops/{id}")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Audited(value = "Изменение кофейни", target = Target.SHOP)
    public ResponseEntity<CoffeeShopDto> updateShop(
            Authentication authentication,
            @PathVariable("id") Long id,
            @Valid @RequestBody CreateShopRequest request) {
        networkAccess.requireShop(authentication.getName(), id);
        return ResponseEntity.ok(adminService.updateShop(id, request));
    }

    @DeleteMapping("/shops/{id}")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Audited(value = "Удаление кофейни", target = Target.SHOP)
    public ResponseEntity<Void> deleteShop(Authentication authentication, @PathVariable("id") Long id) {
        networkAccess.requireShop(authentication.getName(), id);
        adminService.deleteShop(id);
        return ResponseEntity.noContent().build();
    }

    // Baristas see the products too: they keep the stop list.
    @GetMapping("/products")
    public ResponseEntity<List<ProductDto>> getProducts(Authentication authentication, @RequestParam("shopId") Long shopId) {
        networkAccess.requireShop(authentication.getName(), shopId);
        return ResponseEntity.ok(adminService.getProducts(shopId));
    }

    @PostMapping("/products")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Audited(value = "Создание товара", target = Target.PRODUCT)
    public ResponseEntity<ProductDto> createProduct(Authentication authentication, @Valid @RequestBody CreateProductRequest request) {
        networkAccess.requireShop(authentication.getName(), request.getShopId());
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createProduct(request));
    }

    @PutMapping("/products/{id}")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Audited(value = "Изменение товара", target = Target.PRODUCT)
    public ResponseEntity<ProductDto> updateProduct(
            Authentication authentication,
            @PathVariable("id") Long id,
            @Valid @RequestBody CreateProductRequest request) {
        networkAccess.requireProduct(authentication.getName(), id);
        networkAccess.requireShop(authentication.getName(), request.getShopId());
        return ResponseEntity.ok(adminService.updateProduct(id, request));
    }

    @PatchMapping("/products/{id}/availability")
    @Audited(value = "Стоп-лист товаров", target = Target.PRODUCT)
    public ResponseEntity<ProductDto> setProductAvailability(
            Authentication authentication,
            @PathVariable("id") Long id,
            @Valid @RequestBody AvailabilityRequest request) {
        networkAccess.requireProduct(authentication.getName(), id);
        return ResponseEntity.ok(adminService.setProductAvailability(id, request.available()));
    }

    @PatchMapping("/shops/{shopId}/toppings/{toppingId}/availability")
    @Audited(value = "Стоп-лист добавок", target = Target.SHOP, id = "shopId")
    public ResponseEntity<Void> setToppingAvailability(
            Authentication authentication,
            @PathVariable("shopId") Long shopId,
            @PathVariable("toppingId") Long toppingId,
            @Valid @RequestBody AvailabilityRequest request) {
        networkAccess.requireShop(authentication.getName(), shopId);
        adminService.setToppingAvailability(shopId, toppingId, request.available());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/products/{id}")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Audited(value = "Удаление товара", target = Target.PRODUCT)
    public ResponseEntity<Void> deleteProduct(Authentication authentication, @PathVariable("id") Long id) {
        networkAccess.requireProduct(authentication.getName(), id);
        adminService.deleteProduct(id);
        return ResponseEntity.noContent().build();
    }

    // Toppings and cities are shared by every network, so only super admins may change them.
    @PostMapping("/toppings")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Audited(value = "Создание добавки", target = Target.TOPPING)
    public ResponseEntity<ToppingDto> createTopping(@Valid @RequestBody CreateToppingRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createTopping(request));
    }

    @PutMapping("/toppings/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Audited(value = "Изменение добавки", target = Target.TOPPING)
    public ResponseEntity<ToppingDto> updateTopping(
            @PathVariable("id") Long id,
            @Valid @RequestBody CreateToppingRequest request) {
        return ResponseEntity.ok(adminService.updateTopping(id, request));
    }

    @DeleteMapping("/toppings/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Audited(value = "Удаление добавки", target = Target.TOPPING)
    public ResponseEntity<Void> deleteTopping(@PathVariable("id") Long id) {
        adminService.deleteTopping(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/users")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    public ResponseEntity<List<UserDto>> getAllUsers(Authentication authentication) {
        Company network = networkAccess.companyOf(authentication.getName());
        return ResponseEntity.ok(network == null
                ? adminService.getAllUsers()
                : adminService.getNetworkStaff(network.getId()));
    }

    @GetMapping("/users/{userId}/shops")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    public ResponseEntity<List<CoffeeShopDto>> getAssignedShops(Authentication authentication, @PathVariable("userId") Long userId) {
        networkAccess.requireStaffMember(authentication.getName(), userId);
        return ResponseEntity.ok(adminService.getAssignedShops(userId));
    }

    @PostMapping("/users/{userId}/shops/{shopId}")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Audited(value = "Назначение в кофейню", target = Target.USER, id = "userId")
    public ResponseEntity<UserDto> assignShop(
            Authentication authentication,
            @PathVariable("userId") Long userId,
            @PathVariable("shopId") Long shopId) {
        networkAccess.requireStaffMember(authentication.getName(), userId);
        networkAccess.requireShop(authentication.getName(), shopId);
        return ResponseEntity.ok(adminService.assignShop(userId, shopId));
    }

    @DeleteMapping("/users/{userId}/shops/{shopId}")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Audited(value = "Снятие с кофейни", target = Target.USER, id = "userId")
    public ResponseEntity<UserDto> unassignShop(
            Authentication authentication,
            @PathVariable("userId") Long userId,
            @PathVariable("shopId") Long shopId) {
        networkAccess.requireStaffMember(authentication.getName(), userId);
        networkAccess.requireShop(authentication.getName(), shopId);
        return ResponseEntity.ok(adminService.unassignShop(userId, shopId));
    }

    @PostMapping("/orders/{id}/print")
    @PreAuthorize("hasAnyRole('BARISTA', 'MANAGER', 'ADMIN')")
    public ResponseEntity<Void> printOrder(Authentication authentication, @PathVariable("id") Long id) {
        adminService.getOrderById(authentication.getName(), id); // only orders of an accessible shop
        adminService.printOrder(id);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/cities")
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    public ResponseEntity<List<CityDto>> getCities() {
        return ResponseEntity.ok(cityService.getAllCities());
    }

    @PostMapping("/cities")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Audited(value = "Создание города", target = Target.CITY)
    public ResponseEntity<CityDto> createCity(@Valid @RequestBody CreateCityRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(cityService.createCity(request.getName(), request.getRegion(), request.getCountry()));
    }

    @PutMapping("/cities/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Audited(value = "Изменение города", target = Target.CITY)
    public ResponseEntity<CityDto> updateCity(
            @PathVariable("id") Long id,
            @Valid @RequestBody CreateCityRequest request) {
        return ResponseEntity.ok(cityService.updateCity(
                id, request.getName(), request.getRegion(), request.getCountry(), request.isActive()));
    }

    @DeleteMapping("/cities/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Audited(value = "Удаление города", target = Target.CITY)
    public ResponseEntity<Void> deleteCity(@PathVariable("id") Long id) {
        cityService.deleteCity(id);
        return ResponseEntity.noContent().build();
    }
}

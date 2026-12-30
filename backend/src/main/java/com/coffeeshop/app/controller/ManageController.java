package com.coffeeshop.app.controller;

import com.coffeeshop.app.service.audit.Audited;
import com.coffeeshop.app.service.audit.Audited.Target;
import com.coffeeshop.app.dto.manage.ManageDtos.*;
import com.coffeeshop.app.service.ManageService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Panel for super admins (everything) and network admins (shops and staff of their own network). */
@RestController
@RequestMapping("/api/manage")
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class ManageController {

    private static final String SUPER_ADMIN = "hasRole('SUPER_ADMIN')";

    private final ManageService service;

    public ManageController(ManageService service) {
        this.service = service;
    }

    @GetMapping("/companies")
    public List<CompanyView> companies(Authentication auth) {
        return service.companies(auth.getName());
    }

    @PostMapping("/companies")
    @PreAuthorize(SUPER_ADMIN)
    @ResponseStatus(HttpStatus.CREATED)
    @Audited(value = "Создание сети", target = Target.COMPANY)
    public CompanyView createCompany(@Valid @RequestBody CompanyRequest request) {
        return service.createCompany(request.name());
    }

    @PutMapping("/companies/{id}")
    @PreAuthorize(SUPER_ADMIN)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Audited(value = "Переименование сети", target = Target.COMPANY)
    public void renameCompany(@PathVariable("id") Long id, @Valid @RequestBody CompanyRequest request) {
        service.renameCompany(id, request.name());
    }

    @PostMapping("/companies/{id}/block")
    @PreAuthorize(SUPER_ADMIN)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Audited(value = "Блокировка сети", target = Target.COMPANY)
    public void blockCompany(Authentication auth, @PathVariable("id") Long id, @Valid @RequestBody BlockRequest request) {
        service.blockCompany(auth.getName(), id, request.reason());
    }

    @PostMapping("/companies/{id}/unblock")
    @PreAuthorize(SUPER_ADMIN)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Audited(value = "Разблокировка сети", target = Target.COMPANY)
    public void unblockCompany(Authentication auth, @PathVariable("id") Long id) {
        service.unblockCompany(auth.getName(), id);
    }

    @GetMapping("/shops")
    public List<ShopView> shops(Authentication auth) {
        return service.shops(auth.getName());
    }

    @PostMapping("/shops")
    @ResponseStatus(HttpStatus.CREATED)
    @Audited(value = "Создание кофейни", target = Target.SHOP)
    public ShopView createShop(Authentication auth, @Valid @RequestBody ShopRequest request) {
        return service.createShop(auth.getName(), request);
    }

    @PutMapping("/shops/{id}")
    @Audited(value = "Изменение кофейни", target = Target.SHOP)
    public ShopView updateShop(Authentication auth, @PathVariable("id") Long id, @Valid @RequestBody ShopRequest request) {
        return service.updateShop(auth.getName(), id, request);
    }

    @GetMapping("/users")
    public UserPage users(Authentication auth,
                          @RequestParam(name = "query", required = false) String query,
                          @RequestParam(name = "role", required = false) String role,
                          @RequestParam(name = "companyId", required = false) Long companyId,
                          @RequestParam(name = "page", defaultValue = "0") int page) {
        return service.users(auth.getName(), query, role, companyId, page);
    }

    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    @Audited(value = "Добавление сотрудника", target = Target.USER)
    public UserView createUser(Authentication auth, @Valid @RequestBody CreateUserRequest request) {
        return service.createUser(auth.getName(), request);
    }

    @PutMapping("/users/{id}/access")
    @Audited(value = "Изменение доступа", target = Target.USER)
    public UserView updateAccess(Authentication auth, @PathVariable("id") Long id, @Valid @RequestBody AccessRequest request) {
        return service.updateAccess(auth.getName(), id, request);
    }

    @PostMapping("/users/{id}/block")
    @PreAuthorize(SUPER_ADMIN)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Audited(value = "Блокировка пользователя", target = Target.USER)
    public void blockUser(Authentication auth, @PathVariable("id") Long id) {
        service.blockUser(auth.getName(), id);
    }

    @PostMapping("/users/{id}/unblock")
    @PreAuthorize(SUPER_ADMIN)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Audited(value = "Разблокировка пользователя", target = Target.USER)
    public void unblockUser(Authentication auth, @PathVariable("id") Long id) {
        service.unblockUser(auth.getName(), id);
    }

    @PutMapping("/users/{id}/password")
    @PreAuthorize(SUPER_ADMIN)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Audited(value = "Смена пароля пользователя", target = Target.USER)
    public void setPassword(Authentication auth, @PathVariable("id") Long id, @Valid @RequestBody PasswordRequest request) {
        service.setPassword(auth.getName(), id, request.password());
    }
}

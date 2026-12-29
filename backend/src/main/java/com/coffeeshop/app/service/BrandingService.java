package com.coffeeshop.app.service;

import com.coffeeshop.app.config.AccessDeniedException;
import com.coffeeshop.app.domain.*;
import com.coffeeshop.app.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.NoSuchElementException;

@Service
@RequiredArgsConstructor
@Transactional
public class BrandingService {
    private final UserRepository users;
    private final CompanyRepository companies;
    private final CoffeeShopRepository shops;
    private final FileStorageService images;

    public record Branch(Long id, String name, Branding.Content content) {}
    public record Settings(Long id, boolean enabled, Branding branding, List<Branch> branches) {}

    private User actor(String email) {
        return users.findByEmailWithRole(email).orElseThrow(() -> new AccessDeniedException("Нет доступа"));
    }

    private Company company(User user, Long id) {
        if (user.isSuperAdmin()) return companies.findById(id).orElseThrow(NoSuchElementException::new);
        Company own = user.getCompany();
        if (own == null || !own.getId().equals(id)) throw new AccessDeniedException("Нет доступа к сети");
        return own;
    }

    @Transactional(readOnly = true)
    public Settings settings(String email, Long id) {
        User user = actor(email);
        if (id == null && user.getCompany() == null) throw new AccessDeniedException("Выберите сеть");
        Company c = company(user, id == null ? user.getCompany().getId() : id);
        List<Branch> branches = ShopAccess.accessibleShops(user, shops).stream()
                .filter(s -> s.getCompany() != null && c.getId().equals(s.getCompany().getId()))
                .map(s -> new Branch(s.getId(), s.getName(), s.getBrandContent())).toList();
        return new Settings(c.getId(), c.isBrandingEnabled(), c.getBranding(), branches);
    }

    public void requireEnabled(String email, Long id) {
        Company c = company(actor(email), id);
        if (!c.isBrandingEnabled()) throw new AccessDeniedException("Брендинг отключён");
    }

    public void enable(String email, Long id, boolean enabled) {
        User user = actor(email);
        if (!user.isSuperAdmin()) throw new AccessDeniedException("Нет доступа");
        company(user, id).setBrandingEnabled(enabled);
    }

    public void save(String email, Long id, Branding branding) {
        User user = actor(email);
        Company c = company(user, id);
        if (!c.isBrandingEnabled() || !(user.isSuperAdmin() || "ADMIN".equals(user.getRole().getCode())))
            throw new AccessDeniedException("Нет доступа к оформлению");
        images.validateImagePath(branding.logo());
        images.validateImagePath(branding.content().banner());
        c.setBranding(branding);
    }

    public void saveBranch(String email, Long id, Long shopId, Branding.Content content) {
        User user = actor(email);
        Company c = company(user, id);
        if (!user.isSuperAdmin() && !List.of("ADMIN", "MANAGER").contains(user.getRole().getCode()))
            throw new AccessDeniedException("Нет доступа");
        if (!c.isBrandingEnabled()) throw new AccessDeniedException("Брендинг отключён");
        CoffeeShop shop = ShopAccess.accessibleShops(user, shops).stream()
                .filter(s -> shopId.equals(s.getId()) && s.getCompany() != null && id.equals(s.getCompany().getId()))
                .findFirst().orElseThrow(() -> new AccessDeniedException("Нет доступа к кофейне"));
        if (!content.greeting().isEmpty()) throw new IllegalArgumentException("Приветствие задаётся для сети");
        images.validateImagePath(content.banner());
        shop.setBrandContent(content);
    }
}

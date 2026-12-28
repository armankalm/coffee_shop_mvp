package com.coffeeshop.app.service;

import com.coffeeshop.app.domain.CoffeeShop;
import com.coffeeshop.app.domain.User;
import com.coffeeshop.app.repository.CoffeeShopRepository;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * The single rule for "which shops can this person work in": super admins — every shop; staff — shops of
 * their own network, either all of them or the assigned ones; customers and staff without a network — none.
 */
final class ShopAccess {

    private ShopAccess() {}

    static List<CoffeeShop> accessibleShops(User user, CoffeeShopRepository shops) {
        if (user.isSuperAdmin()) {
            return shops.findAllWithCompany();
        }
        if ("USER".equals(user.getRole().getCode()) || user.getCompany() == null) {
            return List.of();
        }
        Long companyId = user.getCompany().getId();
        if (user.isAllNetworkShops()) {
            return shops.findByCompanyWithDetails(companyId);
        }
        return user.getAssignedShops().stream()
                .filter(shop -> shop.getCompany() != null && shop.getCompany().getId().equals(companyId))
                .toList();
    }

    static Set<Long> accessibleShopIds(User user, CoffeeShopRepository shops) {
        return accessibleShops(user, shops).stream().map(CoffeeShop::getId).collect(Collectors.toSet());
    }

    /** Customers can order only from shops that belong to an active network. */
    static boolean isServed(CoffeeShop shop) {
        return shop.getCompany() != null && !shop.getCompany().isBlocked();
    }
}

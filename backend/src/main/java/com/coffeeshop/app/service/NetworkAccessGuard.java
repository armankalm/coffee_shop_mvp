package com.coffeeshop.app.service;

import com.coffeeshop.app.config.AccessDeniedException;
import com.coffeeshop.app.domain.Company;
import com.coffeeshop.app.domain.User;
import com.coffeeshop.app.repository.CoffeeShopRepository;
import com.coffeeshop.app.repository.ProductRepository;
import com.coffeeshop.app.repository.UserRepository;
import org.hibernate.Hibernate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.NoSuchElementException;

/** Keeps staff inside their own network of coffee shops. Super admins pass every check. */
@Service
@Transactional(readOnly = true)
public class NetworkAccessGuard {

    private final UserRepository userRepository;
    private final CoffeeShopRepository coffeeShopRepository;
    private final ProductRepository productRepository;

    public NetworkAccessGuard(UserRepository userRepository,
                              CoffeeShopRepository coffeeShopRepository,
                              ProductRepository productRepository) {
        this.userRepository = userRepository;
        this.coffeeShopRepository = coffeeShopRepository;
        this.productRepository = productRepository;
    }

    /** The caller's network; null only for super admins. */
    public Company companyOf(String email) {
        User user = load(email);
        if (user.isSuperAdmin()) {
            return null;
        }
        if (user.getCompany() == null) {
            throw new AccessDeniedException("Staff member has no network: " + email);
        }
        return (Company) Hibernate.unproxy(user.getCompany());
    }

    public void requireShop(String email, Long shopId) {
        if (!coffeeShopRepository.existsById(shopId)) {
            throw new NoSuchElementException("Coffee shop not found: " + shopId);
        }
        if (!ShopAccess.accessibleShopIds(load(email), coffeeShopRepository).contains(shopId)) {
            throw new AccessDeniedException("Shop " + shopId + " is not accessible for " + email);
        }
    }

    public void requireProduct(String email, Long productId) {
        Long shopId = productRepository.findById(productId)
                .orElseThrow(() -> new NoSuchElementException("Product not found: " + productId))
                .getCoffeeShop().getId();
        requireShop(email, shopId);
    }

    public void requireStaffMember(String email, Long userId) {
        Company company = companyOf(email);
        User target = userRepository.findById(userId)
                .orElseThrow(() -> new NoSuchElementException("User not found: " + userId));
        if (company != null && (target.getCompany() == null || !target.getCompany().getId().equals(company.getId()))) {
            throw new AccessDeniedException("User " + userId + " works for another network");
        }
    }

    private User load(String email) {
        return userRepository.findByEmailWithAssignedShops(email)
                .orElseThrow(() -> new NoSuchElementException("User not found: " + email));
    }
}

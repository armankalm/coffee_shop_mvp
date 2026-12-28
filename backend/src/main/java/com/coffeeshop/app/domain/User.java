package com.coffeeshop.app.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;
import lombok.Builder;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.Set;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    private static final SecureRandom RANDOM = new SecureRandom();

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(name = "name")
    private String name;

    @Column(name = "phone")
    private String phone;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "role_id", nullable = false)
    private RefUserRole role;

    /** Works in every shop of the network; otherwise only in {@link #assignedShops}. */
    @Column(name = "all_network_shops", nullable = false)
    private boolean allNetworkShops;

    /** The network a staff member works for. Null for customers and super admins. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "company_id")
    private Company company;

    @Column(name = "blocked_at")
    private Instant blockedAt;

    /** BCrypt hash; null until a password is set (sign-in by code, Google or Telegram only). */
    @Column(name = "password_hash", length = 60)
    private String passwordHash;

    @Column(name = "password_failed_attempts", nullable = false)
    private int passwordFailedAttempts;

    @Column(name = "password_locked_until")
    private Instant passwordLockedUntil;

    /** Part of every issued token; bumping it signs the user out everywhere. */
    @Column(name = "token_version", nullable = false)
    private int tokenVersion;

    /**
     * The regular USER's currently selected coffee shop for placing orders.
     * Not used for staff authorization — see {@link #assignedShops}.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "coffee_shop_id")
    private CoffeeShop coffeeShop;

    /**
     * Coffee shops a staff member (BARISTA/MANAGER/ADMIN) is assigned to.
     * Used when {@link #allNetworkShops} is off. Empty for regular users.
     */
    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
            name = "user_assigned_shops",
            joinColumns = @JoinColumn(name = "user_id"),
            inverseJoinColumns = @JoinColumn(name = "shop_id"))
    @Builder.Default
    private Set<CoffeeShop> assignedShops = new LinkedHashSet<>();

    /** The number in the customer's bonus card QR code; staff look the customer up by it. */
    @Column(name = "loyalty_code", nullable = false, unique = true, length = 10)
    private String loyaltyCode;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    public boolean isSuperAdmin() {
        return "SUPER_ADMIN".equals(role.getCode());
    }

    /** Blocked personally or together with the company. */
    public boolean isAccessBlocked() {
        return blockedAt != null || (company != null && company.isBlocked());
    }

    public void revokeSessions() {
        tokenVersion++;
    }

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
        if (loyaltyCode == null) {
            loyaltyCode = String.format("%010d", RANDOM.nextLong(10_000_000_000L));
        }
    }
}

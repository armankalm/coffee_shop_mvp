package com.coffeeshop.app.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/** A network (group) of coffee shops together with its staff. A blocked network is hidden from customers and its staff is locked out. */
@Entity
@Table(name = "companies")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Company {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String name;

    @Column(name = "blocked_at")
    private Instant blockedAt;

    @Column(name = "blocked_reason", length = 500)
    private String blockedReason;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Builder.Default
    @Column(nullable = false)
    private boolean brandingEnabled = true;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    private Branding branding;

    public boolean isBlocked() {
        return blockedAt != null;
    }

    @PrePersist
    protected void onCreate() {
        createdAt = Instant.now();
    }
}

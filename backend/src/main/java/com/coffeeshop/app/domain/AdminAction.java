package com.coffeeshop.app.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/** One entry of the admin action history. Plain values, not relations: it outlives what it describes. */
@Entity
@Table(name = "admin_actions")
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class AdminAction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "actor_email", nullable = false)
    private String actorEmail;

    @Column(name = "actor_name")
    private String actorName;

    @Column(name = "actor_role", nullable = false, length = 50)
    private String actorRole;

    /** The network the change belongs to; null for shared data (cities, toppings, reference tables). */
    @Column(name = "company_id")
    private Long companyId;

    @Column(nullable = false, length = 100)
    private String action;

    @Column(length = 600)
    private String target;

    /** One change per line. */
    @Column(nullable = false, columnDefinition = "TEXT")
    private String details;
}

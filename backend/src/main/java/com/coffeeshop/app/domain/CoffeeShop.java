package com.coffeeshop.app.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalTime;

@Entity
@Table(name = "coffee_shops")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CoffeeShop {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    /** The network this shop belongs to. A shop without one is visible to super admins only. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "company_id")
    private Company company;

    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.JSON)
    private Branding.Content brandContent;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "city_id", nullable = false)
    private City city;

    @Column(nullable = false)
    private String address;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "status_id", nullable = false)
    private RefShopStatus status;

    /** Daily working hours; both null means around the clock. */
    @Column(name = "opens_at")
    private LocalTime opensAt;

    /** Earlier than {@link #opensAt} when the shop works past midnight. */
    @Column(name = "closes_at")
    private LocalTime closesAt;

    private Double latitude;

    private Double longitude;

    /** Whether customers can order at this local time: the status is OPEN and it is within working hours. */
    public boolean isOpenAt(LocalTime time) {
        return "OPEN".equals(status.getCode()) && isWithinHours(time);
    }

    private boolean isWithinHours(LocalTime time) {
        if (opensAt == null || closesAt == null) {
            return true;
        }
        boolean opened = !time.isBefore(opensAt);
        boolean notClosed = time.isBefore(closesAt);
        return opensAt.isBefore(closesAt) ? opened && notClosed : opened || notClosed;
    }
}

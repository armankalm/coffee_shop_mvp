package com.coffeeshop.app.dto.shop;

import com.coffeeshop.app.domain.CoffeeShop;
import com.coffeeshop.app.domain.Branding;
import com.fasterxml.jackson.annotation.JsonFormat;

import java.time.LocalTime;

public class CoffeeShopDto {
    private Branding branding;
    public Branding getBranding() { return branding; }

    private Long id;
    private String name;
    private CityDto city;
    private String address;
    private String status;
    private String statusNameRu;
    @JsonFormat(pattern = "HH:mm")
    private LocalTime opensAt;
    @JsonFormat(pattern = "HH:mm")
    private LocalTime closesAt;
    private Boolean openNow;
    private Double latitude;
    private Double longitude;

    public CoffeeShopDto() {}

    public static CoffeeShopDto from(CoffeeShop shop) {
        CoffeeShopDto dto = new CoffeeShopDto();
        dto.id = shop.getId();
        dto.name = shop.getName();
        dto.city = CityDto.from(shop.getCity());
        dto.address = shop.getAddress();
        dto.status = shop.getStatus().getCode();
        dto.statusNameRu = shop.getStatus().getNameRu();
        dto.opensAt = shop.getOpensAt();
        dto.closesAt = shop.getClosesAt();
        dto.latitude = shop.getLatitude();
        dto.longitude = shop.getLongitude();
        return dto;
    }

    /** For customers: also tells whether the shop takes orders at the given local time. */
    public static CoffeeShopDto from(CoffeeShop shop, LocalTime now) {
        CoffeeShopDto dto = from(shop);
        dto.branding = Branding.forShop(shop);
        dto.openNow = shop.isOpenAt(now);
        return dto;
    }

    public Long getId() { return id; }
    public String getName() { return name; }
    public CityDto getCity() { return city; }
    public String getAddress() { return address; }
    public String getStatus() { return status; }
    public String getStatusNameRu() { return statusNameRu; }
    public LocalTime getOpensAt() { return opensAt; }
    public LocalTime getClosesAt() { return closesAt; }
    /** Null in staff responses, where it is not computed. */
    public Boolean getOpenNow() { return openNow; }
    public Double getLatitude() { return latitude; }
    public Double getLongitude() { return longitude; }
}

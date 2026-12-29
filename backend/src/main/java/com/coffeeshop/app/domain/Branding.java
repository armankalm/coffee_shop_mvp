package com.coffeeshop.app.domain;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

public record Branding(
        @NotNull @Size(max = 80) String name,
        @NotNull @Size(max = 140) String slogan,
        @NotNull @Size(max = 512) String logo,
        @Valid Theme theme,
        @Valid @NotNull Content content) {

    private static final String HEX = "#[a-fA-F0-9]{6}";

    public record Theme(
            @NotNull @Pattern(regexp = HEX) String accent,
            @NotNull @Pattern(regexp = HEX) String secondary,
            @NotNull @Pattern(regexp = HEX) String background,
            @NotNull @Pattern(regexp = HEX) String surface,
            boolean dark,
            @Min(0) @Max(28) int radius,
            @NotNull @Pattern(regexp = "Inter|Georgia|Arial|Verdana") String font) {}

    public record Content(
            @NotNull @Size(max = 100) String greeting,
            @NotNull @Size(max = 512) String banner,
            @NotNull @Pattern(regexp = "@?[a-zA-Z0-9._]{0,30}") String instagram,
            @NotNull @Pattern(regexp = "[+0-9 ()-]{0,24}") String whatsapp,
            @NotNull @Pattern(regexp = "[+0-9 ()-]{0,24}") String phone,
            @NotNull @Size(max = 300) @Pattern(regexp = "(?:https://[^\\s]+)?") String website) {}

    public static Branding forShop(CoffeeShop shop) {
        Company company = shop.getCompany();
        if (company == null || company.isBlocked() || !company.isBrandingEnabled()) return null;
        Branding base = company.getBranding();
        Content local = shop.getBrandContent();
        if (local == null) return base;
        if (base == null) return new Branding("", "", "", null, local);
        Content shared = base.content();
        return new Branding(base.name(), base.slogan(), base.logo(), base.theme(), new Content(
                shared.greeting(), fallback(local.banner(), shared.banner()),
                fallback(local.instagram(), shared.instagram()), fallback(local.whatsapp(), shared.whatsapp()),
                fallback(local.phone(), shared.phone()), fallback(local.website(), shared.website())));
    }

    private static String fallback(String value, String inherited) {
        return value.isBlank() ? inherited : value;
    }
}

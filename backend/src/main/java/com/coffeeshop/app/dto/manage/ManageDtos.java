package com.coffeeshop.app.dto.manage;

import com.coffeeshop.app.domain.CoffeeShop;
import com.coffeeshop.app.domain.Company;
import com.coffeeshop.app.domain.User;
import com.coffeeshop.app.repository.CompanyRepository.CompanyStats;
import com.fasterxml.jackson.annotation.JsonFormat;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;

/** Requests and responses of the network / super admin panel. */
public final class ManageDtos {

    private ManageDtos() {}

    public record CompanyRequest(@NotBlank @Size(max = 255) String name) {}

    public record BlockRequest(@Size(max = 500) String reason) {}

    /** {@code companyId} matters for super admins only; network admins always work in their own network.
     * Hours and coordinates are optional; leaving them out clears them. */
    public record ShopRequest(@NotBlank @Size(max = 255) String name,
                              @NotNull Long cityId,
                              @NotBlank @Size(max = 500) String address,
                              @NotBlank String statusCode,
                              Long companyId,
                              @JsonFormat(pattern = "HH:mm") LocalTime opensAt,
                              @JsonFormat(pattern = "HH:mm") LocalTime closesAt,
                              Double latitude, Double longitude) {}

    /** Role USER means "customer": the person leaves the network. */
    public record AccessRequest(@NotBlank String role, Long companyId, boolean allShops, Set<Long> shopIds) {}

    public record CreateUserRequest(@NotBlank @Email @Size(max = 255) String email,
                                    @Size(max = 255) String name,
                                    @NotNull @Valid AccessRequest access) {}

    public record PasswordRequest(@NotBlank @Size(max = 200) String password) {}

    public record CompanyView(Long id, String name, boolean blocked, String blockedReason,
                              long shopCount, long staffCount) {
        public static CompanyView from(CompanyStats stats) {
            return from(stats.getCompany(), stats.getShopCount(), stats.getStaffCount());
        }

        public static CompanyView from(Company c, long shops, long staff) {
            return new CompanyView(c.getId(), c.getName(), c.isBlocked(), c.getBlockedReason(), shops, staff);
        }
    }

    public record ShopView(Long id, String name, String address, Long cityId, String cityName,
                           String status, Long companyId, String companyName,
                           @JsonFormat(pattern = "HH:mm") LocalTime opensAt,
                           @JsonFormat(pattern = "HH:mm") LocalTime closesAt,
                           Double latitude, Double longitude) {
        public static ShopView from(CoffeeShop s) {
            Company c = s.getCompany();
            return new ShopView(s.getId(), s.getName(), s.getAddress(), s.getCity().getId(), s.getCity().getName(),
                    s.getStatus().getCode(), c != null ? c.getId() : null, c != null ? c.getName() : null,
                    s.getOpensAt(), s.getClosesAt(), s.getLatitude(), s.getLongitude());
        }
    }

    public record UserView(Long id, String email, String name, String phone, String role,
                           Long companyId, String companyName, boolean allShops, List<Long> shopIds,
                           boolean blocked, boolean hasPassword, Instant createdAt) {
        public static UserView from(User u) {
            Company c = u.getCompany();
            return new UserView(u.getId(), u.getEmail(), u.getName(), u.getPhone(), u.getRole().getCode(),
                    c != null ? c.getId() : null, c != null ? c.getName() : null,
                    u.isAllNetworkShops(), u.getAssignedShops().stream().map(CoffeeShop::getId).sorted().toList(),
                    u.getBlockedAt() != null, u.getPasswordHash() != null, u.getCreatedAt());
        }
    }

    public record UserPage(List<UserView> items, long total, int page, int pageCount) {}
}

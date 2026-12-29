package com.coffeeshop.app.service;

import com.coffeeshop.app.config.AccessDeniedException;
import com.coffeeshop.app.domain.*;
import com.coffeeshop.app.repository.*;
import org.junit.jupiter.api.Test;
import java.util.Optional;
import java.util.Set;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class BrandingServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final CompanyRepository companies = mock(CompanyRepository.class);
    private final BrandingService service = new BrandingService(users, companies,
            mock(CoffeeShopRepository.class), new FileStorageService("uploads"));
    private final Company network = Company.builder().id(1L).name("Internal").build();
    private final CoffeeShop shop = CoffeeShop.builder().id(7L).company(network).build();
    private final Branding brand = new Branding("Public", "", "", null,
            new Branding.Content("Hello", "", "coffee", "", "12345", ""));

    private void login(String role) {
        User user = User.builder().company(network).allNetworkShops(false).assignedShops(Set.of(shop))
                .role(RefUserRole.builder().code(role).build()).build();
        when(users.findByEmailWithRole("user")).thenReturn(Optional.of(user));
    }

    @Test void isolatesNetworksAndKeepsInternalName() {
        login("ADMIN");
        assertThatThrownBy(() -> service.save("user", 2L, brand)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.enable("user", 1L, false)).isInstanceOf(AccessDeniedException.class);
        service.save("user", 1L, brand);
        assertThat(Branding.forShop(shop)).isEqualTo(brand);
        assertThat(network.getName()).isEqualTo("Internal");
    }

    @Test void managerCanOnlyOverrideAssignedBranch() {
        login("MANAGER");
        network.setBranding(brand);
        var local = new Branding.Content("", "", "", "", "54321", "");
        assertThatThrownBy(() -> service.save("user", 1L, brand)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.saveBranch("user", 1L, 8L, local)).isInstanceOf(AccessDeniedException.class);
        service.saveBranch("user", 1L, 7L, local);
        assertThat(Branding.forShop(shop).content()).isEqualTo(new Branding.Content("Hello", "", "coffee", "", "54321", ""));
    }

    @Test void disabledBrandIsHiddenAndProtected() {
        login("SUPER_ADMIN");
        when(companies.findById(1L)).thenReturn(Optional.of(network));
        network.setBranding(brand);
        service.enable("user", 1L, false);
        assertThat(Branding.forShop(shop)).isNull();
        login("ADMIN");
        assertThatThrownBy(() -> service.save("user", 1L, brand)).isInstanceOf(AccessDeniedException.class);
    }
}

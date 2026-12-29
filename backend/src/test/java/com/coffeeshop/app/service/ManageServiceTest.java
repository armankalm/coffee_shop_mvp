package com.coffeeshop.app.service;

import com.coffeeshop.app.config.AccessDeniedException;
import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.*;
import com.coffeeshop.app.dto.manage.ManageDtos.*;
import com.coffeeshop.app.repository.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.time.LocalTime;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ManageServiceTest {

    @Mock private CompanyRepository companyRepository;
    @Mock private CoffeeShopRepository shopRepository;
    @Mock private UserRepository userRepository;
    @Mock private CityRepository cityRepository;
    @Mock private RefShopStatusRepository shopStatusRepository;
    @Mock private RefUserRoleRepository roleRepository;
    @Mock private PasswordService passwordService;
    @Mock private ApplicationEventPublisher events;
    @InjectMocks private ManageService service;

    private final Company mine = Company.builder().id(1L).name("Mine").build();
    private final Company other = Company.builder().id(2L).name("Other").build();
    private final City city = City.builder().id(1L).name("Алматы").build();
    private final RefShopStatus open = RefShopStatus.builder().code("OPEN").build();
    private final CoffeeShop myShop = CoffeeShop.builder().id(10L).name("S").address("A").city(city).status(open).company(mine).build();
    private final CoffeeShop otherShop = CoffeeShop.builder().id(20L).name("O").address("A").city(city).status(open).company(other).build();
    private User root;
    private User admin;
    private User barista;

    private static RefUserRole role(String code) {
        return RefUserRole.builder().code(code).build();
    }

    private User person(long id, String role, Company company) {
        User user = User.builder().id(id).email(role.toLowerCase() + id + "@t.kz").role(role(role)).company(company).build();
        lenient().when(userRepository.findByEmailWithRole(user.getEmail())).thenReturn(Optional.of(user));
        lenient().when(userRepository.findByIdWithAssignedShops(id)).thenReturn(Optional.of(user));
        return user;
    }

    @BeforeEach
    void setUp() {
        root = person(1, "SUPER_ADMIN", null);
        admin = person(2, "ADMIN", mine);
        barista = person(3, "BARISTA", mine);
        lenient().when(roleRepository.findByCode(anyString())).thenAnswer(i -> Optional.of(role(i.getArgument(0))));
        lenient().when(shopRepository.findByCompanyWithDetails(1L)).thenReturn(List.of(myShop));
        lenient().when(companyRepository.findById(2L)).thenReturn(Optional.of(other));
        lenient().when(userRepository.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @Test
    void networkAdmin_managesOwnStaff() {
        UserView view = service.updateAccess(admin.getEmail(), 3L, new AccessRequest("MANAGER", 2L, false, Set.of(10L)));

        assertThat(view.role()).isEqualTo("MANAGER");
        assertThat(view.companyId()).as("companyId of the request is ignored").isEqualTo(1L);
        assertThat(view.shopIds()).containsExactly(10L);
    }

    @Test
    void networkAdmin_cannotReachOtherNetworksOrCustomersById() {
        person(4, "BARISTA", other);
        person(5, "USER", null);
        AccessRequest request = new AccessRequest("BARISTA", null, true, null);

        assertThatThrownBy(() -> service.updateAccess(admin.getEmail(), 4L, request)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.updateAccess(admin.getEmail(), 5L, request)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void networkAdmin_cannotGrantSuperAdminOrForeignShops() {
        assertThatThrownBy(() -> service.updateAccess(admin.getEmail(), 3L, new AccessRequest("SUPER_ADMIN", null, false, null)))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.updateAccess(admin.getEmail(), 3L, new AccessRequest("BARISTA", null, false, Set.of(20L))))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void networkAdmin_cannotEditForeignShop() {
        when(shopRepository.findByIdWithDetails(20L)).thenReturn(Optional.of(otherShop));

        assertThatThrownBy(() -> service.updateShop(admin.getEmail(), 20L, new ShopRequest("X", 1L, "A", "OPEN", null, null, null, null, null)))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void networkAdmin_cannotPoachStaffByEmail() {
        User foreign = person(6, "BARISTA", other);
        when(userRepository.findByEmailWithAssignedShops(foreign.getEmail())).thenReturn(Optional.of(foreign));

        assertThatThrownBy(() -> service.createUser(admin.getEmail(),
                new CreateUserRequest(foreign.getEmail(), null, new AccessRequest("BARISTA", null, true, null))))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void dismissal_removesNetworkAndShops() {
        barista.setAssignedShops(new LinkedHashSet<>(Set.of(myShop)));

        UserView view = service.updateAccess(admin.getEmail(), 3L, new AccessRequest("USER", null, true, null));

        assertThat(view.companyId()).isNull();
        assertThat(view.allShops()).isFalse();
        assertThat(view.shopIds()).isEmpty();
    }

    @Test
    void nobodyChangesOwnAccess() {
        assertThatThrownBy(() -> service.blockUser(root.getEmail(), 1L)).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.updateAccess(root.getEmail(), 1L, new AccessRequest("USER", null, false, null)))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void shopMovedToAnotherNetwork_dropsOldStaff() {
        when(shopRepository.findByIdWithDetails(10L)).thenReturn(Optional.of(myShop));
        when(cityRepository.findById(1L)).thenReturn(Optional.of(city));
        when(shopStatusRepository.findByCode("OPEN")).thenReturn(Optional.of(open));

        ShopView view = service.updateShop(root.getEmail(), 10L, new ShopRequest("S", 1L, "A", "OPEN", 2L, null, null, null, null));

        assertThat(view.companyId()).isEqualTo(2L);
        verify(shopRepository).removeForeignAssignments(10L);
    }

    @Test
    void shopHoursAndLocation_areSavedAndValidated() {
        when(shopRepository.findByIdWithDetails(10L)).thenReturn(Optional.of(myShop));
        when(cityRepository.findById(1L)).thenReturn(Optional.of(city));
        when(shopStatusRepository.findByCode("OPEN")).thenReturn(Optional.of(open));
        LocalTime eight = LocalTime.of(8, 0);

        ShopView view = service.updateShop(admin.getEmail(), 10L,
                new ShopRequest("S", 1L, "A", "OPEN", null, eight, LocalTime.of(22, 0), 43.2389, 76.8897));
        assertThat(view.opensAt()).isEqualTo(eight);
        assertThat(view.latitude()).isEqualTo(43.2389);

        for (ShopRequest bad : List.of(
                new ShopRequest("S", 1L, "A", "OPEN", null, eight, null, null, null),
                new ShopRequest("S", 1L, "A", "OPEN", null, eight, eight, null, null),
                new ShopRequest("S", 1L, "A", "OPEN", null, null, null, 43.2, null),
                new ShopRequest("S", 1L, "A", "OPEN", null, null, null, 143.2, 76.8))) {
            assertThatThrownBy(() -> service.updateShop(admin.getEmail(), 10L, bad)).isInstanceOf(ApiException.class);
        }
    }

    @Test
    void blockUser_revokesSessions() {
        service.blockUser(root.getEmail(), 3L);

        assertThat(barista.isAccessBlocked()).isTrue();
        assertThat(barista.getTokenVersion()).isEqualTo(1);
    }
}

package com.coffeeshop.app.service;

import com.coffeeshop.app.config.AccessDeniedException;
import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.*;
import com.coffeeshop.app.dto.manage.ManageDtos.*;
import com.coffeeshop.app.repository.*;
import com.coffeeshop.app.service.board.StaffAccessChangedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Networks, their shops and staff. A super admin manages everything; an ADMIN manages the shops and the
 * staff of their own network. Methods that only super admins may call are guarded in ManageController.
 */
@Service
@Transactional
public class ManageService {

    private static final Logger log = LoggerFactory.getLogger(ManageService.class);
    private static final Set<String> STAFF_ROLES = Set.of("BARISTA", "MANAGER", "ADMIN");
    private static final int PAGE_SIZE = 30;

    private final CompanyRepository companyRepository;
    private final CoffeeShopRepository shopRepository;
    private final UserRepository userRepository;
    private final CityRepository cityRepository;
    private final RefShopStatusRepository shopStatusRepository;
    private final RefUserRoleRepository roleRepository;
    private final PasswordService passwordService;
    private final ApplicationEventPublisher events;

    public ManageService(CompanyRepository companyRepository,
                         CoffeeShopRepository shopRepository,
                         UserRepository userRepository,
                         CityRepository cityRepository,
                         RefShopStatusRepository shopStatusRepository,
                         RefUserRoleRepository roleRepository,
                         PasswordService passwordService,
                         ApplicationEventPublisher events) {
        this.companyRepository = companyRepository;
        this.shopRepository = shopRepository;
        this.userRepository = userRepository;
        this.cityRepository = cityRepository;
        this.shopStatusRepository = shopStatusRepository;
        this.roleRepository = roleRepository;
        this.passwordService = passwordService;
        this.events = events;
    }

    // ---- networks ----

    @Transactional(readOnly = true)
    public List<CompanyView> companies(String actorEmail) {
        User actor = actor(actorEmail);
        return companyRepository.findAllWithStats().stream()
                .filter(c -> actor.isSuperAdmin() || c.getCompany().getId().equals(ownCompany(actor).getId()))
                .map(CompanyView::from)
                .toList();
    }

    public CompanyView createCompany(String name) {
        requireFreeName(name, null);
        return CompanyView.from(companyRepository.save(Company.builder().name(name.trim()).build()), 0, 0);
    }

    public void renameCompany(Long id, String name) {
        requireFreeName(name, id);
        company(id).setName(name.trim());
    }

    public void blockCompany(String actorEmail, Long id, String reason) {
        Company company = company(id);
        company.setBlockedAt(Instant.now());
        company.setBlockedReason(reason == null || reason.isBlank() ? null : reason.trim());
        disconnect(shopRepository.findByCompanyWithDetails(id));
        log.info("{} blocked network {} ({})", actorEmail, id, company.getName());
    }

    public void unblockCompany(String actorEmail, Long id) {
        Company company = company(id);
        company.setBlockedAt(null);
        company.setBlockedReason(null);
        log.info("{} unblocked network {} ({})", actorEmail, id, company.getName());
    }

    // ---- shops ----

    @Transactional(readOnly = true)
    public List<ShopView> shops(String actorEmail) {
        User actor = actor(actorEmail);
        List<CoffeeShop> shops = actor.isSuperAdmin()
                ? shopRepository.findAllWithCompany()
                : shopRepository.findByCompanyWithDetails(ownCompany(actor).getId());
        return shops.stream().map(ShopView::from).toList();
    }

    public ShopView createShop(String actorEmail, ShopRequest request) {
        CoffeeShop shop = new CoffeeShop();
        apply(actor(actorEmail), shop, request);
        return ShopView.from(shopRepository.save(shop));
    }

    public ShopView updateShop(String actorEmail, Long id, ShopRequest request) {
        User actor = actor(actorEmail);
        CoffeeShop shop = shopRepository.findByIdWithDetails(id)
                .orElseThrow(() -> new NoSuchElementException("Coffee shop not found: " + id));
        requireOwn(actor, shop.getCompany());
        Company before = shop.getCompany();
        apply(actor, shop, request);
        if (!Objects.equals(idOf(before), idOf(shop.getCompany()))) shop.setBrandContent(null);
        shopRepository.saveAndFlush(shop);
        if (!Objects.equals(idOf(before), idOf(shop.getCompany()))) {
            ShopView view = ShopView.from(shop);
            disconnect(List.of(shop));
            shopRepository.removeForeignAssignments(id);
            log.info("{} moved shop {} from network {} to {}", actorEmail, id, idOf(before), view.companyId());
            return view;
        }
        return ShopView.from(shop);
    }

    private void apply(User actor, CoffeeShop shop, ShopRequest request) {
        validateHours(request);
        validateLocation(request);
        shop.setOpensAt(request.opensAt());
        shop.setClosesAt(request.closesAt());
        shop.setLatitude(request.latitude());
        shop.setLongitude(request.longitude());
        shop.setName(request.name().trim());
        shop.setAddress(request.address().trim());
        shop.setCity(cityRepository.findById(request.cityId())
                .orElseThrow(() -> ApiException.badRequest("Город не найден")));
        shop.setStatus(shopStatusRepository.findByCode(request.statusCode())
                .orElseThrow(() -> ApiException.badRequest("Неизвестный статус кофейни")));
        if (actor.isSuperAdmin()) {
            shop.setCompany(request.companyId() != null ? company(request.companyId()) : null);
        } else {
            shop.setCompany(ownCompany(actor));
        }
    }

    private static void validateHours(ShopRequest request) {
        if ((request.opensAt() == null) != (request.closesAt() == null)) {
            throw ApiException.badRequest("Укажите и время открытия, и время закрытия");
        }
        if (request.opensAt() != null && request.opensAt().equals(request.closesAt())) {
            throw ApiException.badRequest("Время открытия и закрытия совпадает. Для круглосуточной работы оставьте поля пустыми.");
        }
    }

    private static void validateLocation(ShopRequest request) {
        Double lat = request.latitude();
        Double lon = request.longitude();
        if (lat == null && lon == null) {
            return;
        }
        if (lat == null || lon == null || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) {
            throw ApiException.badRequest("Неверные координаты кофейни");
        }
    }

    // ---- people ----

    @Transactional(readOnly = true)
    public UserPage users(String actorEmail, String query, String role, Long companyId, int page) {
        User actor = actor(actorEmail);
        long scope = actor.isSuperAdmin() ? (companyId != null ? companyId : 0) : ownCompany(actor).getId();
        String needle = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        Page<User> found = userRepository.search("%" + needle + "%", role == null ? "" : role, scope,
                PageRequest.of(Math.max(page, 0), PAGE_SIZE));
        if (found.hasContent()) {
            userRepository.fetchAssignedShops(found.getContent());
        }
        return new UserPage(found.getContent().stream().map(UserView::from).toList(),
                found.getTotalElements(), found.getNumber(), found.getTotalPages());
    }

    /** Adds a person by email before they have ever signed in, or gives access to an existing customer. */
    public UserView createUser(String actorEmail, CreateUserRequest request) {
        User actor = actor(actorEmail);
        String email = request.email().toLowerCase(Locale.ROOT).trim();
        User user = userRepository.findByEmailWithAssignedShops(email).orElse(null);
        if (user != null && !"USER".equals(user.getRole().getCode())) {
            throw new ApiException(org.springframework.http.HttpStatus.CONFLICT, "Этот человек уже работает в сети");
        }
        if (user == null) {
            user = User.builder().email(email).build();
        }
        if (user.getName() == null && request.name() != null && !request.name().isBlank()) {
            user.setName(request.name().trim());
        }
        applyAccess(actor, user, request.access());
        log.info("{} added {} as {} to network {}", actorEmail, email, request.access().role(), idOf(user.getCompany()));
        return UserView.from(userRepository.save(user));
    }

    public UserView updateAccess(String actorEmail, Long userId, AccessRequest request) {
        User actor = actor(actorEmail);
        User user = user(userId);
        requireNotSelf(actor, user);
        if (!actor.isSuperAdmin()) {
            requireOwn(actor, user.getCompany());
        }
        Set<Long> before = ShopAccess.accessibleShopIds(user, shopRepository);
        applyAccess(actor, user, request);
        events.publishEvent(new StaffAccessChangedEvent(before));
        log.info("{} set access of user {}: {} in network {}", actorEmail, userId, request.role(), idOf(user.getCompany()));
        return UserView.from(user);
    }

    public void blockUser(String actorEmail, Long userId) {
        User user = user(userId);
        requireNotSelf(actor(actorEmail), user);
        user.setBlockedAt(Instant.now());
        user.revokeSessions();
        events.publishEvent(new StaffAccessChangedEvent(ShopAccess.accessibleShopIds(user, shopRepository)));
        log.info("{} blocked user {}", actorEmail, userId);
    }

    public void unblockUser(String actorEmail, Long userId) {
        user(userId).setBlockedAt(null);
        log.info("{} unblocked user {}", actorEmail, userId);
    }

    public void setPassword(String actorEmail, Long userId, String password) {
        User user = user(userId);
        requireNotSelf(actor(actorEmail), user);
        passwordService.set(user, password);
        log.info("{} set a new password for user {}", actorEmail, userId);
    }

    private void applyAccess(User actor, User user, AccessRequest request) {
        String role = request.role();
        boolean staff = STAFF_ROLES.contains(role);
        if (!staff && !"USER".equals(role) && !("SUPER_ADMIN".equals(role) && actor.isSuperAdmin())) {
            throw ApiException.badRequest("Недопустимая роль");
        }

        Company company = null;
        Set<CoffeeShop> shops = new LinkedHashSet<>();
        if (staff) {
            if (actor.isSuperAdmin() && request.companyId() == null) {
                throw ApiException.badRequest("Выберите сеть для сотрудника");
            }
            company = actor.isSuperAdmin() ? company(request.companyId()) : ownCompany(actor);
            if (!request.allShops() && request.shopIds() != null) {
                Set<Long> wanted = request.shopIds();
                shops = shopRepository.findByCompanyWithDetails(company.getId()).stream()
                        .filter(s -> wanted.contains(s.getId()))
                        .collect(Collectors.toCollection(LinkedHashSet::new));
                if (shops.size() != wanted.size()) {
                    throw ApiException.badRequest("Кофейня не входит в сеть сотрудника");
                }
            }
        }
        user.setRole(roleRepository.findByCode(role).orElseThrow());
        user.setCompany(company);
        user.setAllNetworkShops(staff && request.allShops());
        user.setAssignedShops(shops);
    }

    // ---- helpers ----

    private User actor(String email) {
        return userRepository.findByEmailWithRole(email)
                .orElseThrow(() -> new NoSuchElementException("User not found: " + email));
    }

    private User user(Long id) {
        return userRepository.findByIdWithAssignedShops(id)
                .orElseThrow(() -> new NoSuchElementException("User not found: " + id));
    }

    private Company company(Long id) {
        return companyRepository.findById(id)
                .orElseThrow(() -> new NoSuchElementException("Network not found: " + id));
    }

    private static Company ownCompany(User actor) {
        if (actor.getCompany() == null) {
            throw new AccessDeniedException("No network: " + actor.getEmail());
        }
        return actor.getCompany();
    }

    private static void requireOwn(User actor, Company target) {
        if (!actor.isSuperAdmin() && !Objects.equals(idOf(target), ownCompany(actor).getId())) {
            throw new AccessDeniedException("Another network");
        }
    }

    /** Nobody can lock themselves out, so there is always at least one super admin left. */
    private static void requireNotSelf(User actor, User target) {
        if (actor.getId().equals(target.getId())) {
            throw ApiException.badRequest("Свой доступ изменить нельзя. Пароль меняется в профиле.");
        }
    }

    private void requireFreeName(String name, Long exceptId) {
        companyRepository.findByNameIgnoreCase(name.trim())
                .filter(c -> !c.getId().equals(exceptId))
                .ifPresent(c -> { throw ApiException.badRequest("Сеть с таким названием уже есть"); });
    }

    private void disconnect(Collection<CoffeeShop> shops) {
        events.publishEvent(new StaffAccessChangedEvent(
                shops.stream().map(CoffeeShop::getId).collect(Collectors.toSet())));
    }

    private static Long idOf(Company company) {
        return company != null ? company.getId() : null;
    }
}

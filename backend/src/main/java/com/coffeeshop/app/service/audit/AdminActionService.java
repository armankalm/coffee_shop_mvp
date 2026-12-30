package com.coffeeshop.app.service.audit;

import com.coffeeshop.app.config.AccessDeniedException;
import com.coffeeshop.app.domain.*;
import com.coffeeshop.app.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** The admin action history: readable snapshots of what admins edit, writing entries and listing them. */
@Service
@RequiredArgsConstructor
@Transactional
public class AdminActionService {

    private static final int PAGE_SIZE = 30;

    private final AdminActionRepository actions;
    private final UserRepository users;
    private final CompanyRepository companies;
    private final CoffeeShopRepository shops;
    private final ProductRepository products;
    private final ToppingRepository toppings;
    private final CityRepository cities;

    public record View(Long id, Instant createdAt, String actorEmail, String actorName, String actorRole,
                       Long companyId, String action, String target, String details) {
        static View from(AdminAction a) {
            return new View(a.getId(), a.getCreatedAt(), a.getActorEmail(), a.getActorName(), a.getActorRole(),
                    a.getCompanyId(), a.getAction(), a.getTarget(), a.getDetails());
        }
    }

    public record ActionPage(List<View> items, long total, int page, int pageCount) {}

    /** Network admins always get their own network, whatever they ask for. */
    @Transactional(readOnly = true)
    public ActionPage list(String actorEmail, Long companyId, int page) {
        User actor = users.findByEmailWithRole(actorEmail).orElseThrow(() -> new AccessDeniedException("Нет доступа"));
        Long scope = companyId;
        if (!actor.isSuperAdmin()) {
            if (actor.getCompany() == null) throw new AccessDeniedException("No network: " + actorEmail);
            scope = actor.getCompany().getId();
        }
        PageRequest request = PageRequest.of(Math.max(page, 0), PAGE_SIZE);
        Page<AdminAction> found = scope == null
                ? actions.findAllByOrderByIdDesc(request) : actions.findByCompanyIdOrderByIdDesc(scope, request);
        return new ActionPage(found.getContent().stream().map(View::from).toList(),
                found.getTotalElements(), found.getNumber(), found.getTotalPages());
    }

    void record(String actorEmail, String action, String fallbackName, Snapshot before, Snapshot after) {
        User actor = users.findByEmailWithRole(actorEmail).orElseThrow();
        Snapshot known = after != null ? after : before;
        // Someone dismissed from a network has none afterwards: the entry belongs to the network they left.
        Long companyId = Stream.of(after, before).filter(Objects::nonNull)
                .map(Snapshot::companyId).filter(Objects::nonNull).findFirst().orElse(null);
        actions.save(AdminAction.builder()
                .createdAt(Instant.now())
                .actorEmail(actorEmail).actorName(actor.getName()).actorRole(actor.getRole().getCode())
                .companyId(companyId)
                .action(action)
                .target(known != null ? known.name() : fallbackName)
                .details(Snapshot.diff(before, after))
                .build());
    }

    /** Null when there is no such object. */
    @Transactional(readOnly = true)
    Snapshot snapshot(Audited.Target target, Long id) {
        if (id == null) return null;
        return switch (target) {
            case COMPANY -> companies.findById(id).map(this::company).orElse(null);
            case SHOP -> shops.findById(id).map(this::shop).orElse(null);
            case USER -> users.findByIdWithAssignedShops(id).map(this::user).orElse(null);
            case PRODUCT -> products.findById(id).filter(p -> p.getDeletedAt() == null).map(this::product).orElse(null);
            case TOPPING -> toppings.findById(id).map(this::topping).orElse(null);
            case CITY -> cities.findById(id).map(this::city).orElse(null);
            case OTHER -> null;
        };
    }

    private Snapshot company(Company c) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("Название", c.getName());
        f.put("Заблокирована", yes(c.isBlocked()));
        f.put("Причина блокировки", text(c.getBlockedReason()));
        f.put("Брендинг разрешён", yes(c.isBrandingEnabled()));
        Branding b = c.getBranding();
        if (b != null) {
            f.put("Публичное название", b.name());
            f.put("Слоган", b.slogan());
            f.put("Логотип", b.logo());
            Branding.Theme t = b.theme();
            f.put("Тема", t == null ? "" : String.join(", ", t.accent(), t.secondary(), t.background(), t.surface(),
                    t.dark() ? "тёмная" : "светлая", t.font(), "скругление " + t.radius()));
            content(f, b.content());
        }
        return new Snapshot(c.getId(), c.getName(), f);
    }

    private Snapshot shop(CoffeeShop s) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("Название", s.getName());
        f.put("Город", s.getCity().getName());
        f.put("Адрес", s.getAddress());
        f.put("Статус", s.getStatus().getNameRu());
        f.put("Сеть", s.getCompany() == null ? "" : s.getCompany().getName());
        f.put("Часы работы", s.getOpensAt() == null ? "круглосуточно" : s.getOpensAt() + "–" + s.getClosesAt());
        f.put("Координаты", s.getLatitude() == null ? "" : s.getLatitude() + ", " + s.getLongitude());
        f.put("Добавки в стоп-листе", names(toppings.findAllById(toppings.findStoppedIds(s.getId())).stream()
                .map(Topping::getName)));
        if (s.getBrandContent() != null) content(f, s.getBrandContent());
        return new Snapshot(idOf(s.getCompany()), s.getName(), f);
    }

    private static void content(Map<String, String> f, Branding.Content c) {
        f.put("Приветствие", c.greeting());
        f.put("Баннер", c.banner());
        f.put("Instagram", c.instagram());
        f.put("WhatsApp", c.whatsapp());
        f.put("Телефон", c.phone());
        f.put("Сайт", c.website());
    }

    private Snapshot user(User u) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("Имя", text(u.getName()));
        f.put("Роль", u.getRole().getNameRu());
        f.put("Сеть", u.getCompany() == null ? "" : u.getCompany().getName());
        f.put("Кофейни", u.isAllNetworkShops() ? "все" : names(u.getAssignedShops().stream().map(CoffeeShop::getName)));
        f.put("Заблокирован", yes(u.getBlockedAt() != null));
        return new Snapshot(idOf(u.getCompany()), u.getEmail(), f);
    }

    private Snapshot product(Product p) {
        CoffeeShop shop = p.getCoffeeShop();
        Map<String, String> f = new LinkedHashMap<>();
        f.put("Название", p.getName());
        f.put("Кофейня", shop.getName());
        f.put("Категория", p.getCategory().getNameRu());
        f.put("Цена", money(p.getBasePrice()));
        f.put("Описание", text(p.getDescription()));
        f.put("В наличии", yes(p.isAvailable()));
        f.put("Фото", text(p.getImagePath()));
        f.put("Добавки", names(p.getAvailableToppings().stream().map(Topping::getName)));
        return new Snapshot(idOf(shop.getCompany()), p.getName() + " (" + shop.getName() + ")", f);
    }

    private Snapshot topping(Topping t) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("Название", t.getName());
        f.put("Тип", t.getType().getNameRu());
        f.put("Цена", money(t.getPrice()));
        f.put("Не сочетается с", names(t.getIncompatibleWith().stream().map(Topping::getName)));
        return new Snapshot(null, t.getName(), f);
    }

    private Snapshot city(City c) {
        Map<String, String> f = new LinkedHashMap<>();
        f.put("Название", c.getName());
        f.put("Регион", text(c.getRegion()));
        f.put("Страна", text(c.getCountry()));
        f.put("Активен", yes(c.isActive()));
        return new Snapshot(null, c.getName(), f);
    }

    private static Long idOf(Company company) {
        return company == null ? null : company.getId();
    }

    private static String text(String value) {
        return value == null ? "" : value;
    }

    private static String yes(boolean value) {
        return value ? "да" : "нет";
    }

    private static String money(BigDecimal value) {
        return value.stripTrailingZeros().toPlainString();
    }

    private static String names(Stream<String> values) {
        return values.sorted().collect(Collectors.joining(", "));
    }
}

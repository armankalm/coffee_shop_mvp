package com.coffeeshop.app.service;

import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.User;
import com.coffeeshop.app.domain.Order;
import com.coffeeshop.app.domain.OrderItem;
import java.math.BigDecimal;
import java.math.RoundingMode;
import com.coffeeshop.app.repository.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional
public class RankService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Almaty");
    private final JdbcTemplate db;
    private final UserRepository users;
    private final LoyaltyService loyalty;
    private final NetworkAccessGuard guard;

    public record Tier(String name, int threshold) {}
    public static final List<Tier> TIERS = List.of(
            new Tier("Зёрнышко", 0), new Tier("Любитель кофе", 100), new Tier("Кофеман", 300),
            new Tier("Знаток кофе", 700), new Tier("Кофейный эксперт", 1500),
            new Tier("Мастер кофе", 3000), new Tier("Легенда кофе", 5000));

    public enum GiftKind { PRODUCT, TOPPING, ANY_TOPPING }
    public record Perk(@Min(2) @Max(7) int tier, @NotBlank @Size(max=160) String title, boolean monthly,
                       @Min(1) @Max(10) Integer discountPercent, GiftKind giftKind, @Positive Long giftId) {
        public Perk(int tier, String title, boolean monthly, Integer discountPercent) {
            this(tier,title,monthly,discountPercent,null,null);
        }
        public Perk {
            if (discountPercent != null) title = "Скидка " + discountPercent + "%";
        }
    }
    public record Program(boolean enabled, boolean includePast, @Min(0) @Max(3650) int idleDays,
                          @Min(1) @Max(6) int dropSteps, @NotNull @Size(max=6) List<@NotNull @Valid Perk> perks) {}
    public record Feedback(long orderId, int stars, String comment) {}
    public record Settings(List<Tier> tiers, Program program, List<Feedback> reviews) {}
    public record Entry(String reason, long source, int points, Instant earnedAt, Long shopId) {}
    public record Offer(Perk perk, String state) {}
    public record Local(int tier, int idleDays, int dropSteps, LocalDate nextDrop, List<Offer> offers) {}
    public record Progress(long userId, List<Tier> tiers, int points, int tier, Local local, int orders,
                           int shops, int drinks, List<Entry> history, String inviteCode, boolean canInvite,
                           List<Long> reviewable) {}
    private record Rule(Perk perk, Instant start) {}

    private User user(String email) {
        return users.findByEmail(email).orElseThrow();
    }

    private List<Rule> rules(long shop) {
        return db.query("""
                SELECT k.*,left(coalesce(p.name,t.name,k.title),160) AS label FROM coffee_perks k
                LEFT JOIN products p ON k.gift_kind='PRODUCT' AND k.gift_id=p.id AND p.coffee_shop_id=k.shop_id
                LEFT JOIN toppings t ON k.gift_kind='TOPPING' AND k.gift_id=t.id
                WHERE k.shop_id=? ORDER BY k.tier
                """, (r,i) ->
                new Rule(new Perk(r.getInt("tier"),r.getString("label"),r.getBoolean("monthly"),
                        r.getObject("discount_percent",Integer.class),
                        r.getString("gift_kind")==null ? null : GiftKind.valueOf(r.getString("gift_kind")),
                        r.getObject("gift_id",Long.class)),
                        r.getTimestamp("started_at").toInstant()), shop);
    }

    private String giftTitle(long shop, Perk perk) {
        if (perk.giftKind==null && perk.giftId==null) return perk.title.strip();
        if (perk.discountPercent!=null || perk.giftKind==null ||
                (perk.giftKind==GiftKind.ANY_TOPPING) != (perk.giftId==null)) {
            throw ApiException.badRequest("Проверьте тип подарка");
        }
        if (perk.giftKind==GiftKind.ANY_TOPPING) return "Любая добавка";
        String query = perk.giftKind==GiftKind.PRODUCT
                ? "SELECT left(name,160) FROM products WHERE coffee_shop_id=? AND id=? AND deleted_at IS NULL AND base_price>0"
                : """
                  SELECT DISTINCT left(t.name,160) FROM toppings t JOIN product_toppings pt ON pt.topping_id=t.id
                  JOIN products p ON pt.product_id=p.id
                  WHERE p.coffee_shop_id=? AND t.id=? AND p.deleted_at IS NULL AND t.price>0
                  """;
        return db.queryForList(query,String.class,shop,perk.giftId).stream().findFirst()
                .orElseThrow(()->ApiException.badRequest("Подарка нет в меню этой кофейни. Выберите другой."));
    }

    private Program config(long shop, List<Rule> rules) {
        return db.query("SELECT * FROM coffee_program WHERE shop_id=?", (r,i) ->
                new Program(r.getBoolean("enabled"),r.getBoolean("include_past"),r.getInt("idle_days"),
                        r.getInt("drop_steps"),rules.stream().map(Rule::perk).toList()),shop)
                .stream().findFirst().orElse(new Program(false,false,0,1,List.of()));
    }

    public Settings settings(String email, long shop) {
        guard.requireShop(email,shop);
        List<Feedback> reviews = db.query("""
            SELECT r.* FROM coffee_reviews r JOIN orders o ON o.id=r.order_id
            WHERE o.shop_id=? ORDER BY o.created_at DESC LIMIT 30
            """, (r,i) -> new Feedback(r.getLong("order_id"),r.getInt("stars"),r.getString("feedback")),shop);
        return new Settings(TIERS,config(shop,rules(shop)),reviews);
    }

    public void save(String email, long shop, Program p) {
        guard.requireShop(email,shop);
        if (p.perks.stream().map(Perk::tier).distinct().count()!=p.perks.size()
                || (p.enabled && p.perks.isEmpty())) throw ApiException.badRequest("Укажите подарки для разных уровней");
        db.update("""
            INSERT INTO coffee_program(shop_id,enabled,include_past,idle_days,drop_steps) VALUES (?,?,?,?,?)
            ON CONFLICT(shop_id) DO UPDATE SET enabled=excluded.enabled,include_past=excluded.include_past,
            idle_days=excluded.idle_days,drop_steps=excluded.drop_steps,
            started_at=CASE WHEN excluded.enabled AND NOT coffee_program.enabled THEN now()
                            ELSE coffee_program.started_at END
            """,shop,p.enabled,p.includePast,p.idleDays,p.dropSteps);
        for (int level=2; level<=TIERS.size(); level++) {
            final int tier=level;
            Perk perk=p.perks.stream().filter(x -> x.tier==tier).findFirst().orElse(null);
            if (perk==null) db.update("DELETE FROM coffee_perks WHERE shop_id=? AND tier=?",shop,tier);
            else db.update("""
                INSERT INTO coffee_perks(shop_id,tier,title,monthly,discount_percent,gift_kind,gift_id) VALUES (?,?,?,?,?,?,?)
                ON CONFLICT(shop_id,tier) DO UPDATE SET title=excluded.title,monthly=excluded.monthly,
                discount_percent=excluded.discount_percent,gift_kind=excluded.gift_kind,gift_id=excluded.gift_id
                """,shop,tier,giftTitle(shop,perk),perk.monthly,perk.discountPercent,
                    perk.giftKind==null ? null : perk.giftKind.name(),perk.giftId);
        }
    }

    private List<Entry> entries(long id) {
        return db.query("SELECT * FROM coffee_points WHERE user_id=? ORDER BY earned_at,id",
                (r,i) -> new Entry(r.getString("reason"),r.getLong("source_id"),r.getInt("points"),
                        r.getTimestamp("earned_at").toInstant(),r.getObject("shop_id",Long.class)),id);
    }

    static int tier(int points) {
        return (int) TIERS.stream().filter(t -> t.threshold<=points).count();
    }

    static int localTier(int global, long days, Program p) {
        return p.idleDays==0 ? global : (int)Math.max(1,global-days/p.idleDays*p.dropSteps);
    }

    static String state(Perk perk, int global, int local, boolean prior, boolean used) {
        if (used) return "USED";
        if (perk.tier>global) return "FUTURE";
        if (prior) return "PRIOR";
        if (perk.tier>local) return "PAUSED";
        if (perk.monthly && perk.tier!=local) return "OTHER";
        return "READY";
    }

    private Local local(User user, long shop, List<Entry> history, LocalDate today) {
        List<Rule> rules=rules(shop);
        Program p=config(shop,rules);
        if (!p.enabled) return null;
        Instant start=db.queryForObject("SELECT started_at FROM coffee_program WHERE shop_id=?",
                (r,i)->r.getTimestamp(1).toInstant(),shop);
        Instant last=user.getCreatedAt().isAfter(start) ? user.getCreatedAt() : start;
        int total=0;
        Map<Integer,Instant> reached=new HashMap<>();
        for (Entry e: history) {
            if (e.reason.equals("ORDER") && Objects.equals(e.shopId,shop) && e.earnedAt.isAfter(last)) last=e.earnedAt;
            int before=tier(total);
            total+=e.points;
            for (int t=before+1;t<=tier(total);t++) reached.put(t,e.earnedAt);
        }
        int global=tier(total);
        long days=Math.max(0,ChronoUnit.DAYS.between(last.atZone(ZONE).toLocalDate(),today));
        int level=localTier(global,days,p);
        LocalDate next=p.idleDays>0 && level>1 ? today.plusDays(p.idleDays-days%p.idleDays) : null;
        List<String> spent=db.queryForList("""
            SELECT tier || ':' || period FROM coffee_redemptions WHERE user_id=? AND shop_id=?
            """,String.class,user.getId(),shop);
        List<Offer> offers=new ArrayList<>();
        for (Rule rule: rules) {
            Perk perk=rule.perk;
            Instant earned=reached.get(perk.tier);
            boolean prior=!p.includePast && earned!=null && (earned.isBefore(start) || earned.isBefore(rule.start));
            boolean used=spent.contains(perk.tier+":"+(perk.monthly ? YearMonth.from(today).toString() : "once"));
            offers.add(new Offer(perk,state(perk,global,level,prior,used)));
        }
        return new Local(level,p.idleDays,p.dropSteps,next,offers);
    }

    @Transactional(readOnly=true)
    public Progress progress(String email, Long shop, boolean details) {
        User u=user(email);
        long id=u.getId();
        List<Entry> history=entries(id);
        int total=history.stream().mapToInt(Entry::points).sum();
        int orders=(int)history.stream().filter(e->e.reason.equals("ORDER")).count();
        Local local=shop==null ? null : local(u,shop,history,LocalDate.now(ZONE));
        String code=details ? db.queryForObject("SELECT invite_code::text FROM users WHERE id=?",String.class,id) : null;
        boolean canInvite=details && orders==0 && !db.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM coffee_invites WHERE guest_id=?)",Boolean.class,id);
        List<Long> reviewable=details ? db.queryForList("""
                SELECT source_id FROM coffee_points p WHERE user_id=? AND reason='ORDER'
                AND NOT EXISTS(SELECT 1 FROM coffee_reviews WHERE order_id=p.source_id) ORDER BY earned_at DESC
                """,Long.class,id) : List.of();
        Collections.reverse(history);
        return new Progress(id,TIERS,total,tier(total),local,orders,
                (int)history.stream().filter(e->e.reason.equals("SHOP")).count(),
                (int)history.stream().filter(e->e.reason.equals("DRINK")).count(),
                details ? history : List.of(),code,canInvite,reviewable);
    }

    public void invite(String email, UUID code) {
        long id=user(email).getId();
        users.lockById(id);
        if (db.update("""
            INSERT INTO coffee_invites(guest_id,inviter_id)
            SELECT ?,id FROM users WHERE invite_code=? AND id<>? AND blocked_at IS NULL
            AND NOT EXISTS (SELECT 1 FROM coffee_points WHERE user_id=? AND reason='ORDER')
            ON CONFLICT DO NOTHING
            """,id,code,id,id)==0) throw ApiException.badRequest("Код недействителен или первый заказ уже получен");
    }

    public void review(String email,long order,int stars,String feedback) {
        long id=user(email).getId();
        if (db.update("""
            INSERT INTO coffee_reviews(order_id,stars,feedback)
            SELECT source_id,?,? FROM coffee_points WHERE user_id=? AND reason='ORDER' AND source_id=?
            ON CONFLICT DO NOTHING
            """,stars,feedback.strip(),id,order)==0) throw ApiException.badRequest("Отзыв уже оставлен или заказ недоступен");
        db.update("""
            INSERT INTO coffee_points(user_id,shop_id,reason,source_id,points)
            SELECT user_id,shop_id,'REVIEW',source_id,10 FROM coffee_points
            WHERE user_id=? AND reason='ORDER' AND source_id=?
            """,id,order);
    }

    private List<Perk> readyPerks(User u, long shop, LocalDate today, boolean lock) {
        if (lock) {
            users.lockById(u.getId());
            db.queryForList("SELECT shop_id FROM coffee_program WHERE shop_id=? FOR UPDATE",shop);
        }
        Local local=local(u,shop,entries(u.getId()),today);
        return local==null ? List.of() : local.offers.stream()
                .filter(o->o.state.equals("READY")).map(Offer::perk).toList();
    }

    private record Gift(OrderItem line, String name, BigDecimal price) {}

    static BigDecimal menuGift(Order order, Perk perk) {
        Gift best = null;
        for (OrderItem line : order.getItems()) {
            if (line.getQuantity() <= line.getFreeQuantity()) continue;
            var product = line.getProduct();
            if (perk.giftKind == GiftKind.PRODUCT) {
                if (product.getId().equals(perk.giftId)) {
                    best = new Gift(line, product.getName(), product.getBasePrice());
                    break;
                }
            } else {
                for (var topping : line.getToppings()) {
                    if ((perk.giftKind == GiftKind.ANY_TOPPING || topping.getId().equals(perk.giftId))
                            && (best == null || topping.getPrice().compareTo(best.price)>0)) {
                        best = new Gift(line, topping.getName(), topping.getPrice());
                    }
                }
            }
        }
        if (best == null || best.price.signum()<=0) throw ApiException.badRequest("В заказе нет платной позиции для этого подарка");
        best.line.setGiftedProduct(perk.giftKind == GiftKind.PRODUCT);
        best.line.setRankGift(best.name);
        order.setRankGift(best.name);
        return best.price;
    }

    /** Lock before inserting the order. The redemption and order share the checkout transaction. */
    public String applyDiscount(Order order, Perk choice) {
        LocalDate today = LocalDate.now(ZONE);
        if (order.isAnonymousCounter() || (choice.discountPercent == null && choice.giftKind == null) ||
                !readyPerks(order.getUser(), order.getShop().getId(), today, true).contains(choice)) {
            throw ApiException.badRequest("Награда недоступна. Обновите заказ и выберите привилегию заново.");
        }
        BigDecimal savings = choice.giftKind != null ? menuGift(order,choice)
                : order.getTotal().multiply(BigDecimal.valueOf(choice.discountPercent))
                .movePointLeft(2).setScale(2, RoundingMode.HALF_UP);
        if (savings.signum() <= 0) throw ApiException.badRequest("Скидка не требуется для этого заказа");
        order.setRankPercent(choice.discountPercent);
        order.setRankSavings(savings);
        order.setTotal(order.getTotal().subtract(savings));
        return choice.monthly ? YearMonth.from(today).toString() : "once";
    }

    public void recordDiscount(Order order, Perk choice, String period) {
        db.update("""
            INSERT INTO coffee_redemptions(shop_id,user_id,tier,period,title,order_id) VALUES(?,?,?,?,?,?)
            """, order.getShop().getId(),order.getUser().getId(),choice.tier,period,choice.title,order.getId());
    }

    public List<Perk> available(String email,long shop,String code,Perk redeem) {
        guard.requireShop(email,shop);
        User u=loyalty.findCustomer(code);
        LocalDate today=LocalDate.now(ZONE);
        List<Perk> ready=readyPerks(u,shop,today,redeem!=null);
        if (redeem==null) return ready;
        if (redeem.discountPercent!=null || redeem.giftKind!=null || !ready.contains(redeem))
            throw ApiException.badRequest("Подарок уже выдан или больше недоступен");
        db.update("""
            INSERT INTO coffee_redemptions(shop_id,user_id,tier,period,title,staff_id) VALUES(?,?,?,?,?,?)
            """,shop,u.getId(),redeem.tier,redeem.monthly ? YearMonth.from(today).toString() : "once",
                redeem.title,user(email).getId());
        return ready.stream().filter(p->!p.equals(redeem)).toList();
    }
}

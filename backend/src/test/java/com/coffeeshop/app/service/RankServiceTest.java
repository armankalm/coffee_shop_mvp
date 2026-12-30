package com.coffeeshop.app.service;

import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.User;
import com.coffeeshop.app.domain.CoffeeShop;
import com.coffeeshop.app.domain.Order;
import com.coffeeshop.app.domain.OrderItem;
import com.coffeeshop.app.domain.Product;
import com.coffeeshop.app.domain.Topping;
import com.coffeeshop.app.service.RankService.GiftKind;
import java.math.BigDecimal;
import com.coffeeshop.app.repository.UserRepository;
import com.coffeeshop.app.service.RankService.*;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class RankServiceTest {
    private final Perk syrup = new Perk(2, "Сироп", false, null);
    private final Perk milk = new Perk(2, "Молоко", true, null);

    @Test
    void giftCoversOnePaidUnitAndNeverDuplicatesFreeCoffee() {
        Product product = Product.builder().id(4L).name("Кофе").basePrice(BigDecimal.valueOf(800)).build();
        Topping milk = Topping.builder().id(9L).name("Молоко").price(BigDecimal.valueOf(200)).build();
        Topping syrup = Topping.builder().id(8L).name("Сироп").price(BigDecimal.valueOf(90)).build();
        OrderItem line = OrderItem.builder().product(product).quantity(3).toppings(Set.of(milk,syrup)).build();
        Order basket = Order.builder().items(Set.of(line)).build();
        Perk any = new Perk(2,"Любая добавка",false,null,GiftKind.ANY_TOPPING,null);
        assertEquals(milk.getPrice(),RankService.menuGift(basket,any));
        assertEquals("Молоко",line.getRankGift());
        assertEquals(syrup.getPrice(),RankService.menuGift(basket,new Perk(2,"Сироп",false,null,GiftKind.TOPPING,8L)));
        assertEquals(product.getBasePrice(),RankService.menuGift(basket,new Perk(2,"Кофе",false,null,GiftKind.PRODUCT,4L)));
        assertTrue(line.isGiftedProduct());
        line.setFreeQuantity(3);
        assertThrows(ApiException.class,()->RankService.menuGift(basket,any));
    }

    @Test
    void localDecayIsOptionalAndNeverChangesGlobalPoints() {
        assertEquals(1, RankService.tier(99));
        assertEquals(2, RankService.tier(100));
        assertEquals(7, RankService.tier(5000));
        Program p = new Program(true, true, 30, 2, List.of(syrup));
        assertEquals(6, RankService.localTier(6,29,p));
        assertEquals(4, RankService.localTier(6,30,p));
        assertEquals(2, RankService.localTier(6,60,p));
        assertEquals(1, RankService.localTier(6,900,p));
        assertEquals(6, RankService.localTier(6,900,new Program(true,true,0,2,List.of(syrup))));
    }

    @Test
    void monthlyRequiresExactLocalTierWhileOneTimeRewardsRemainAvailable() {
        assertEquals("READY",RankService.state(syrup,4,3,false,false));
        assertEquals("OTHER",RankService.state(milk,4,3,false,false));
        assertEquals("READY",RankService.state(milk,4,2,false,false));
        assertEquals("PAUSED",RankService.state(syrup,4,1,false,false));
        assertEquals("PRIOR",RankService.state(syrup,4,3,true,false));
        assertEquals("USED",RankService.state(syrup,4,3,false,true));
    }

    // Point only at a fresh disposable PostgreSQL database. Includes the demo fixtures.
    @Test
    @EnabledIfEnvironmentVariable(named="RANK_TEST_DATABASE", matches="jdbc:postgresql://127[.]0[.]0[.]1:[0-9]+/rank_test")
    void endToEnd() {
        var ds = new DriverManagerDataSource(System.getenv("RANK_TEST_DATABASE"),"postgres",System.getenv("RANK_TEST_PASSWORD"));
        Flyway.configure().dataSource(ds).locations("classpath:db/migration","classpath:db/seed").load().migrate();
        var db = new JdbcTemplate(ds);
        var users = mock(UserRepository.class);
        var loyalty = mock(LoyaltyService.class);
        var ranks = new RankService(db,users,loyalty,mock(NetworkAccessGuard.class));
        long shop = db.queryForObject("select min(id) from coffee_shops",Long.class);
        long other = db.queryForObject("select max(id) from coffee_shops",Long.class);
        for (String email : List.of("guest","friend")) {
            long id = db.queryForObject("""
                insert into users(email,role_id,loyalty_code) select ?,id,? from ref_user_roles where code='USER' returning id
                """,Long.class,email,email);
            User u = User.builder().id(id).createdAt(Instant.now().minus(60,ChronoUnit.DAYS)).build();
            when(users.findByEmail(email)).thenReturn(Optional.of(u));
            when(loyalty.findCustomer(email)).thenReturn(u);
        }
        var guest = ranks.progress("guest",shop,true);
        assertNull(guest.local());
        ranks.invite("guest",UUID.fromString(ranks.progress("friend",shop,true).inviteCode()));
        ranks.save("friend",shop,new Program(true,false,30,1,List.of(syrup)));
        assertEquals(syrup,ranks.settings("friend",shop).program().perks().get(0));
        long order = db.queryForObject("""
            insert into orders(user_id,shop_id,total,status_id) select ?,?,800,id from ref_order_statuses where code='READY' returning id
            """,Long.class,guest.userId(),shop);
        db.update("""
            insert into order_items(order_id,product_id,quantity,price,status_id)
            select ?,p.id,2,800,s.id from products p,ref_order_statuses s,ref_product_categories c
            where s.code='READY' and c.id=p.category_id and c.code='COFFEE' limit 1
            """,order);
        db.update("update orders set status_id=(select id from ref_order_statuses where code='COMPLETED') where id=?",order);
        assertEquals(110,ranks.progress("guest",shop,true).points());
        assertEquals(100,ranks.progress("friend",shop,true).points());
        ranks.review("guest",order,5,"Отлично");
        assertEquals("Отлично",ranks.settings("friend",shop).reviews().get(0).comment());
        assertTrue(ranks.settings("friend",other).reviews().isEmpty());
        assertThrows(ApiException.class,()->ranks.review("guest",order,5,"Ещё"));
        db.update("update users set name='Гость',phone='123' where email='guest'");
        db.update("update users set phone='456' where email='guest'");
        assertEquals(140,ranks.progress("guest",shop,true).points());
        db.update("""
            insert into orders(user_id,shop_id,total,status_id,at_counter,anonymous_counter)
            select ?,?,800,id,true,true from ref_order_statuses where code='READY'
            """,guest.userId(),shop);
        db.update("update orders set status_id=(select id from ref_order_statuses where code='COMPLETED') where anonymous_counter");
        assertEquals(140,ranks.progress("guest",shop,true).points());
        assertEquals(List.of(syrup),ranks.available("friend",shop,"guest",null));
        ranks.available("friend",shop,"guest",syrup);
        assertThrows(ApiException.class,()->ranks.available("friend",shop,"guest",syrup));
        ranks.save("friend",other,new Program(true,false,30,1,List.of(milk)));
        assertTrue(ranks.available("friend",other,"guest",null).isEmpty());
        ranks.save("friend",other,new Program(true,true,30,1,List.of(milk)));
        ranks.available("friend",other,"guest",milk);
        assertTrue(ranks.available("friend",other,"guest",null).isEmpty());
        db.update("update coffee_redemptions set period='2000-01' where shop_id=?",other);
        assertEquals(List.of(milk),ranks.available("friend",other,"guest",null));
        db.update("update coffee_program set started_at=now()-interval '35 days' where shop_id=?",other);
        assertEquals(1,ranks.progress("guest",other,true).local().tier());
        assertEquals(2,ranks.progress("guest",shop,true).local().tier());
        assertTrue(ranks.available("friend",other,"guest",null).isEmpty());
        db.update("""
            insert into orders(user_id,shop_id,total,status_id) select ?,?,800,id from ref_order_statuses where code='READY'
            """,guest.userId(),other);
        db.update("update orders set status_id=(select id from ref_order_statuses where code='COMPLETED') where user_id=? and shop_id=?",guest.userId(),other);
        assertEquals(2,ranks.progress("guest",other,true).local().tier());
        assertEquals(190,ranks.progress("guest",other,true).points());
        Perk discount = new Perk(2, "", true, 7);
        ranks.save("friend",other,new Program(true,true,30,1,List.of(discount)));
        assertThrows(ApiException.class, () -> ranks.available("friend",other,"guest",discount));
        Order basket = Order.builder().user(users.findByEmail("guest").orElseThrow())
                .shop(CoffeeShop.builder().id(other).build()).total(new BigDecimal("1000.50")).build();
        assertThrows(ApiException.class, () -> ranks.applyDiscount(basket,new Perk(2,"",true,10)));
        String period = ranks.applyDiscount(basket,discount);
        assertEquals(new BigDecimal("70.04"),basket.getRankSavings());
        assertEquals(new BigDecimal("930.46"),basket.getTotal());
        basket.setId(db.queryForObject("""
            insert into orders(user_id,shop_id,total,status_id,rank_percent,rank_savings)
            select ?,?,?,id,?,? from ref_order_statuses where code='NEW' returning id
            """,Long.class,guest.userId(),other,basket.getTotal(),basket.getRankPercent(),basket.getRankSavings()));
        ranks.recordDiscount(basket,discount,period);
        assertThrows(ApiException.class, () -> ranks.applyDiscount(basket,discount));
        db.update("update orders set status_id=(select id from ref_order_statuses where code='CANCELLED') where id=?",basket.getId());
        assertEquals(List.of(discount),ranks.available("friend",other,"guest",null));
        long id = db.queryForObject("select min(id) from products where coffee_shop_id=?",Long.class,other);
        Perk menu = new Perk(2,"Опечатка",true,null,GiftKind.PRODUCT,id);
        ranks.save("friend",other,new Program(true,true,0,1,List.of(menu)));
        Perk loaded = ranks.available("friend",other,"guest",null).get(0);
        assertEquals(db.queryForObject("select name from products where id=?",String.class,id),loaded.title());
        assertThrows(ApiException.class,()->ranks.available("friend",other,"guest",loaded));
        assertThrows(ApiException.class,()->ranks.save("friend",shop,new Program(true,true,0,1,List.of(menu))));
        assertEquals(100,ranks.progress("friend",shop,true).points());
        ranks.save("friend",shop,new Program(false,true,0,1,List.of(syrup)));
        assertNull(ranks.progress("guest",shop,true).local());
    }
}

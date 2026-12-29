package com.coffeeshop.app.domain;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.time.LocalTime;

import static org.assertj.core.api.Assertions.assertThat;

class CoffeeShopHoursTest {

    private static CoffeeShop shop(String status, LocalTime opens, LocalTime closes) {
        return CoffeeShop.builder().status(RefShopStatus.builder().code(status).build())
                .opensAt(opens).closesAt(closes).build();
    }

    @ParameterizedTest
    @CsvSource({
            "08:00, 22:00, 07:59, false",
            "08:00, 22:00, 08:00, true",
            "08:00, 22:00, 21:59, true",
            "08:00, 22:00, 22:00, false",
            // Past midnight
            "18:00, 02:00, 23:30, true",
            "18:00, 02:00, 01:59, true",
            "18:00, 02:00, 02:00, false",
            "18:00, 02:00, 12:00, false",
            "08:00, 00:00, 23:59, true",
            "08:00, 00:00, 00:00, false",
    })
    void followsWorkingHours(LocalTime opens, LocalTime closes, LocalTime now, boolean open) {
        assertThat(shop("OPEN", opens, closes).isOpenAt(now)).isEqualTo(open);
    }

    @Test
    void withoutHours_onlyTheStatusMatters() {
        assertThat(shop("OPEN", null, null).isOpenAt(LocalTime.MIDNIGHT)).isTrue();
        assertThat(shop("TEMPORARILY_CLOSED", null, null).isOpenAt(LocalTime.NOON)).isFalse();
    }
}

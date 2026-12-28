package com.coffeeshop.app.service.telegram;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TelegramInitDataValidatorTest {

    private static final String BOT_TOKEN = "123456:TEST-token";
    private static final String USER_JSON = "{\"id\":42,\"first_name\":\"Иван\",\"last_name\":\"Петров\",\"username\":\"ivan\"}";

    private final TelegramInitDataValidator validator = new TelegramInitDataValidator(BOT_TOKEN, new ObjectMapper());

    @Test
    void acceptsCorrectlySignedData() {
        var user = validator.validate(sign(Instant.now().getEpochSecond(), BOT_TOKEN));

        assertThat(user.id()).isEqualTo(42);
        assertThat(user.displayName()).isEqualTo("Иван Петров");
    }

    @Test
    void rejectsDataSignedWithAnotherToken() {
        assertThatThrownBy(() -> validator.validate(sign(Instant.now().getEpochSecond(), "999:other")))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsTamperedUser() {
        String initData = sign(Instant.now().getEpochSecond(), BOT_TOKEN).replace("42", "43");
        assertThatThrownBy(() -> validator.validate(initData)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsExpiredData() {
        long twoDaysAgo = Instant.now().minusSeconds(2 * 24 * 3600).getEpochSecond();
        assertThatThrownBy(() -> validator.validate(sign(twoDaysAgo, BOT_TOKEN)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    /** Builds initData the way Telegram does. */
    private static String sign(long authDate, String token) {
        String dataCheckString = "auth_date=" + authDate + "\nquery_id=AAA\nuser=" + USER_JSON;
        byte[] secret = hmac("WebAppData".getBytes(StandardCharsets.UTF_8), token);
        String hash = HexFormat.of().formatHex(hmac(secret, dataCheckString));
        return "query_id=AAA&user=" + URLEncoder.encode(USER_JSON, StandardCharsets.UTF_8)
                + "&auth_date=" + authDate + "&hash=" + hash;
    }

    private static byte[] hmac(byte[] key, String message) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}

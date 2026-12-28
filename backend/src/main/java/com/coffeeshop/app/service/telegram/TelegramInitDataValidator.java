package com.coffeeshop.app.service.telegram;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

/**
 * Validates Telegram Mini App {@code initData} as described in
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app :
 * secret = HMAC_SHA256(key="WebAppData", bot_token); hash = hex(HMAC_SHA256(secret, data_check_string)),
 * where data_check_string is every field except "hash", sorted by key, joined as "key=value" with '\n'.
 */
@Component
public class TelegramInitDataValidator {

    /** initData older than this is rejected so a leaked string can't be replayed forever. */
    private static final Duration MAX_AGE = Duration.ofDays(1);

    private final String botToken;
    private final ObjectMapper objectMapper;

    public TelegramInitDataValidator(@Value("${app.telegram.bot-token:}") String botToken, ObjectMapper objectMapper) {
        this.botToken = botToken.trim();
        this.objectMapper = objectMapper;
    }

    public record TelegramUser(long id, String firstName, String lastName, String username) {
        public String displayName() {
            String full = ((firstName == null ? "" : firstName) + " " + (lastName == null ? "" : lastName)).trim();
            return full.isEmpty() ? username : full;
        }
    }

    public TelegramUser validate(String initData) {
        if (botToken.isBlank()) {
            throw new IllegalStateException("Telegram sign-in is not configured");
        }
        Map<String, String> fields = parse(initData);
        String hash = fields.remove("hash");
        if (hash == null || hash.isBlank()) {
            throw new IllegalArgumentException("Invalid Telegram data");
        }

        String dataCheckString = fields.entrySet().stream()
                .map(e -> e.getKey() + "=" + e.getValue())
                .collect(Collectors.joining("\n"));
        byte[] secret = hmacSha256("WebAppData".getBytes(StandardCharsets.UTF_8), botToken);
        byte[] expected = hmacSha256(secret, dataCheckString);
        byte[] actual;
        try {
            actual = HexFormat.of().parseHex(hash);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Invalid Telegram data");
        }
        if (!MessageDigest.isEqual(expected, actual)) {
            throw new IllegalArgumentException("Invalid Telegram data");
        }

        long authDate = parseLong(fields.get("auth_date"));
        if (Instant.ofEpochSecond(authDate).isBefore(Instant.now().minus(MAX_AGE))) {
            throw new IllegalArgumentException("Telegram data has expired, reopen the app");
        }

        try {
            JsonNode user = objectMapper.readTree(fields.getOrDefault("user", ""));
            long id = user.path("id").asLong(0);
            if (id == 0) {
                throw new IllegalArgumentException("Invalid Telegram data");
            }
            return new TelegramUser(id,
                    textOrNull(user, "first_name"),
                    textOrNull(user, "last_name"),
                    textOrNull(user, "username"));
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalArgumentException("Invalid Telegram data");
        }
    }

    private static Map<String, String> parse(String initData) {
        Map<String, String> fields = new TreeMap<>();
        for (String pair : initData.split("&")) {
            int eq = pair.indexOf('=');
            if (eq <= 0) {
                continue;
            }
            fields.put(URLDecoder.decode(pair.substring(0, eq), StandardCharsets.UTF_8),
                    URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8));
        }
        return fields;
    }

    private static byte[] hmacSha256(byte[] key, String message) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static long parseLong(String value) {
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Invalid Telegram data");
        }
    }

    private static String textOrNull(JsonNode node, String field) {
        String value = node.path(field).asText("");
        return value.isBlank() ? null : value;
    }
}

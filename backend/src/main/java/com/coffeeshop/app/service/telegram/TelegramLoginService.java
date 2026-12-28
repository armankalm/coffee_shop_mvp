package com.coffeeshop.app.service.telegram;

import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.TelegramLoginToken;
import com.coffeeshop.app.dto.auth.AuthResponse;
import com.coffeeshop.app.repository.TelegramLoginTokenRepository;
import com.coffeeshop.app.service.AuthService;
import com.fasterxml.jackson.annotation.JsonInclude;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;

/**
 * Browser sign-in through the bot: the site shows t.me/&lt;bot&gt;?start=login_&lt;token&gt;, the person presses
 * «Войти» in the bot, and the browser, which polls with the same token, receives the session.
 */
@Service
public class TelegramLoginService {

    static final String START_PREFIX = "login_";
    static final Duration TTL = Duration.ofMinutes(10);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final TelegramLoginTokenRepository tokens;
    private final AuthService authService;
    private volatile String botUsername = "";

    public TelegramLoginService(TelegramLoginTokenRepository tokens, AuthService authService) {
        this.tokens = tokens;
        this.authService = authService;
    }

    public record LoginStart(String token, String botUrl, long expiresInSec) {}

    /** {@code status}: pending, expired or ok (then {@code auth} is present). */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record LoginStatus(String status, AuthResponse auth) {}

    /** Called by the bot once it is connected; until then this way of signing in is unavailable. */
    void setBotUsername(String botUsername) {
        this.botUsername = botUsername;
    }

    @Transactional
    public LoginStart start() {
        if (botUsername.isBlank()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Вход через Telegram сейчас недоступен");
        }
        Instant now = Instant.now();
        tokens.deleteExpired(now);
        // 32 bytes are 43 characters in base64url: fits both /start and callback_data (64 at most).
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tokens.save(TelegramLoginToken.builder().tokenHash(hash(token)).expiresAt(now.plus(TTL)).build());
        return new LoginStart(token, "https://t.me/" + botUsername + "?start=" + START_PREFIX + token, TTL.toSeconds());
    }

    @Transactional(readOnly = true)
    public boolean isPending(String token) {
        return tokens.findById(hash(token))
                .filter(t -> t.getConfirmedAt() == null && t.getExpiresAt().isAfter(Instant.now()))
                .isPresent();
    }

    @Transactional
    public boolean confirm(String token, long telegramId, String name) {
        return tokens.confirm(hash(token), telegramId, name, Instant.now()) == 1;
    }

    // noRollbackFor: a blocked account must not leave the token usable.
    @Transactional(noRollbackFor = ApiException.class)
    public LoginStatus poll(String token) {
        String hash = hash(token);
        TelegramLoginToken row = tokens.findById(hash)
                .filter(t -> t.getExpiresAt().isAfter(Instant.now()))
                .orElse(null);
        if (row == null) {
            return new LoginStatus("expired", null);
        }
        if (row.getConfirmedAt() == null) {
            return new LoginStatus("pending", null);
        }
        if (tokens.consume(hash) != 1) {
            return new LoginStatus("expired", null);
        }
        return new LoginStatus("ok", authService.loginWithTelegram(row.getTelegramId(), row.getTelegramName()));
    }

    private static String hash(String token) {
        try {
            return HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}

package com.coffeeshop.app.service;

import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.User;
import com.coffeeshop.app.dto.auth.AuthResponse;
import com.coffeeshop.app.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.NoSuchElementException;

/** Optional password sign-in next to email codes, Google and Telegram. */
@Service
public class PasswordService {

    static final int MAX_ATTEMPTS = 5;
    static final Duration LOCK = Duration.ofMinutes(15);
    private static final int MIN_LENGTH = 8;
    /** BCrypt silently ignores everything after 72 bytes. */
    private static final int MAX_BYTES = 72;

    private final UserRepository userRepository;
    private final AuthService authService;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    /** Compared against when there is no password, so response time does not reveal which accounts exist. */
    private final String dummyHash = encoder.encode("no-such-password");

    public PasswordService(UserRepository userRepository, AuthService authService) {
        this.userRepository = userRepository;
        this.authService = authService;
    }

    // noRollbackFor: the failed-attempt counter must be saved although the request fails.
    @Transactional(noRollbackFor = ApiException.class)
    public AuthResponse login(String email, String password) {
        User user = userRepository.findByEmailWithRole(email.toLowerCase(Locale.ROOT).trim()).orElse(null);
        boolean hasPassword = user != null && user.getPasswordHash() != null;
        boolean matches = encoder.matches(password, hasPassword ? user.getPasswordHash() : dummyHash);
        if (!hasPassword) {
            throw wrongCredentials();
        }
        verify(user, matches, "Неверный логин или пароль");
        return authService.issueTokens(user);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public AuthResponse changeOwn(String email, String currentPassword, String newPassword) {
        User user = userRepository.findByEmailWithRole(email)
                .orElseThrow(() -> new NoSuchElementException("User not found: " + email));
        if (user.getPasswordHash() != null) {
            verify(user, currentPassword != null && encoder.matches(currentPassword, user.getPasswordHash()),
                    "Текущий пароль неверный");
        }
        set(user, newPassword);
        return authService.issueTokens(user);
    }

    /** Validates and stores the password and signs the user out everywhere. */
    public void set(User user, String newPassword) {
        if (newPassword.length() < MIN_LENGTH) {
            throw ApiException.badRequest("Пароль должен быть не короче " + MIN_LENGTH + " символов");
        }
        if (newPassword.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw ApiException.badRequest("Пароль слишком длинный");
        }
        user.setPasswordHash(encoder.encode(newPassword));
        user.setPasswordFailedAttempts(0);
        user.setPasswordLockedUntil(null);
        user.revokeSessions();
    }

    private void verify(User user, boolean matches, String error) {
        Instant now = Instant.now();
        if (user.getPasswordLockedUntil() != null && user.getPasswordLockedUntil().isAfter(now)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,
                    "Слишком много неверных попыток. Подождите 15 минут или войдите другим способом.");
        }
        if (matches) {
            user.setPasswordFailedAttempts(0);
            user.setPasswordLockedUntil(null);
            return;
        }
        int attempts = user.getPasswordFailedAttempts() + 1;
        if (attempts >= MAX_ATTEMPTS) {
            user.setPasswordFailedAttempts(0);
            user.setPasswordLockedUntil(now.plus(LOCK));
        } else {
            user.setPasswordFailedAttempts(attempts);
        }
        throw ApiException.badRequest(error);
    }

    private static ApiException wrongCredentials() {
        return ApiException.badRequest("Неверный логин или пароль");
    }
}

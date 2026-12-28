package com.coffeeshop.app.service;

import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.CoffeeShop;
import com.coffeeshop.app.domain.RefUserRole;
import com.coffeeshop.app.domain.User;
import com.coffeeshop.app.dto.auth.AuthResponse;
import com.coffeeshop.app.repository.CoffeeShopRepository;
import com.coffeeshop.app.repository.RefUserRoleRepository;
import com.coffeeshop.app.repository.UserRepository;
import com.coffeeshop.app.security.JwtTokenProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final UserRepository userRepository;
    private final OtpService otpService;
    private final JwtTokenProvider tokenProvider;
    private final RefUserRoleRepository refUserRoleRepository;
    private final CoffeeShopRepository coffeeShopRepository;

    // Self-reference to allow @Transactional(REQUIRES_NEW) on tryRegisterUser to be applied via the proxy.
    @Lazy
    @Autowired
    private AuthService self;

    public AuthService(UserRepository userRepository,
                       OtpService otpService,
                       JwtTokenProvider tokenProvider,
                       RefUserRoleRepository refUserRoleRepository,
                       CoffeeShopRepository coffeeShopRepository) {
        this.userRepository = userRepository;
        this.otpService = otpService;
        this.tokenProvider = tokenProvider;
        this.refUserRoleRepository = refUserRoleRepository;
        this.coffeeShopRepository = coffeeShopRepository;
    }

    /**
     * Returns the OTP code when running in dev mode (see OtpService#isDevMode), null otherwise.
     */
    public String requestCode(String email) {
        email = email.toLowerCase(Locale.ROOT).trim();
        // Auto-register new users in a separate transaction so that a concurrent-registration
        // DataIntegrityViolationException does not poison the transaction used by otpService.generateAndSend.
        if (!userRepository.existsByEmail(email)) {
            self.tryRegisterUser(email);
        }
        return otpService.generateAndSend(email);
    }

    /**
     * Runs in its own REQUIRES_NEW transaction so a DataIntegrityViolationException from a
     * concurrent registration only rolls back this transaction, leaving the caller's context clean.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void tryRegisterUser(String email) {
        try {
            RefUserRole userRole = refUserRoleRepository.findByCode("USER")
                    .orElseThrow(() -> new NoSuchElementException("User role USER not found in reference table"));
            List<CoffeeShop> activeShops = coffeeShopRepository.findFirstByStatusCode("OPEN", PageRequest.of(0, 1));
            CoffeeShop defaultShop = activeShops.isEmpty() ? null : activeShops.get(0);
            User user = User.builder()
                    .email(email)
                    .role(userRole)
                    .coffeeShop(defaultShop)
                    .build();
            userRepository.saveAndFlush(user);
            log.info("Auto-registered new user: {}", email);
        } catch (DataIntegrityViolationException e) {
            // Another concurrent request already registered this user — that's fine
            log.debug("Concurrent registration for {}, user already exists", email);
        }
    }

    // noRollbackFor: the failed-attempt counter must survive the exception, or codes could be guessed without limit.
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public AuthResponse verifyCode(String email, String code) {
        email = email.toLowerCase(Locale.ROOT).trim();
        boolean valid = otpService.verifyCode(email, code);
        if (!valid) {
            throw new IllegalArgumentException("Invalid or expired OTP code");
        }

        User user = userRepository.findByEmailWithRole(email)
                .orElseThrow(() -> new IllegalStateException("User not found after OTP verification"));

        return issueTokens(user);
    }

    /**
     * Signs in a user whose email was verified by Google. Unknown emails are auto-registered,
     * the same way as the OTP flow does it.
     */
    @Transactional
    public AuthResponse loginWithGoogle(String email, String name) {
        email = email.toLowerCase(Locale.ROOT).trim();
        if (!userRepository.existsByEmail(email)) {
            self.tryRegisterUser(email);
        }

        User user = userRepository.findByEmailWithRole(email)
                .orElseThrow(() -> new IllegalStateException("User not found after Google sign-in"));
        if ((user.getName() == null || user.getName().isBlank()) && name != null && !name.isBlank()) {
            user.setName(name);
        }

        return issueTokens(user);
    }

    /**
     * Signs in a Telegram Mini App user whose initData signature was already verified.
     * Accounts are keyed by email everywhere (JWT subject), so a Telegram user gets a stable
     * synthetic address tg&lt;telegramId&gt;@telegram.user and is auto-registered on first sign-in.
     */
    @Transactional(noRollbackFor = ApiException.class)
    public AuthResponse loginWithTelegram(long telegramId, String name) {
        String email = "tg" + telegramId + "@telegram.user";
        if (!userRepository.existsByEmail(email)) {
            self.tryRegisterUser(email);
        }

        User user = userRepository.findByEmailWithRole(email)
                .orElseThrow(() -> new IllegalStateException("User not found after Telegram sign-in"));
        if ((user.getName() == null || user.getName().isBlank()) && name != null && !name.isBlank()) {
            user.setName(name);
        }

        return issueTokens(user);
    }

    @Transactional(readOnly = true)
    public AuthResponse refresh(String refreshToken) {
        if (!tokenProvider.validateToken(refreshToken) || !tokenProvider.isRefreshToken(refreshToken)) {
            throw new IllegalArgumentException("Invalid or expired refresh token");
        }

        String email = tokenProvider.getEmailFromToken(refreshToken).toLowerCase(Locale.ROOT).trim();
        User user = userRepository.findByEmailWithRole(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found: " + email));

        if (tokenProvider.getVersionFromToken(refreshToken) != user.getTokenVersion()) {
            throw new IllegalArgumentException("Refresh token was revoked");
        }
        return issueTokens(user);
    }

    /** The only place where sessions are created: blocked accounts never get one. */
    public AuthResponse issueTokens(User user) {
        if (user.isAccessBlocked()) {
            throw ApiException.forbidden(user.getBlockedAt() != null
                    ? "Аккаунт заблокирован. Обратитесь к администратору."
                    : "Сеть кофеен заблокирована. Обратитесь к администратору.");
        }
        String email = user.getEmail();
        String role = user.getRole().getCode();
        return new AuthResponse(
                tokenProvider.generateAccessToken(email, role, user.getTokenVersion()),
                tokenProvider.generateRefreshToken(email, role, user.getTokenVersion()),
                email, role);
    }
}

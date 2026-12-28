package com.coffeeshop.app.controller;

import com.coffeeshop.app.dto.auth.AuthResponse;
import com.coffeeshop.app.dto.auth.PasswordLoginRequest;
import com.coffeeshop.app.dto.auth.TelegramStatusRequest;
import com.coffeeshop.app.security.RequestRateLimiter;
import com.coffeeshop.app.service.PasswordService;
import com.coffeeshop.app.service.telegram.TelegramLoginService;
import jakarta.servlet.http.HttpServletRequest;
import com.coffeeshop.app.dto.auth.RefreshTokenRequest;
import com.coffeeshop.app.dto.auth.RequestCodeRequest;
import com.coffeeshop.app.dto.auth.TelegramAuthRequest;
import com.coffeeshop.app.service.telegram.TelegramInitDataValidator;
import com.coffeeshop.app.dto.auth.VerifyCodeRequest;
import com.coffeeshop.app.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final long TEN_MINUTES = 10 * 60 * 1000L;

    private final AuthService authService;
    private final PasswordService passwordService;
    private final TelegramInitDataValidator telegramInitDataValidator;
    private final TelegramLoginService telegramLoginService;
    private final RequestRateLimiter rateLimiter;

    public AuthController(AuthService authService,
                          PasswordService passwordService,
                          TelegramInitDataValidator telegramInitDataValidator,
                          TelegramLoginService telegramLoginService,
                          RequestRateLimiter rateLimiter) {
        this.authService = authService;
        this.passwordService = passwordService;
        this.telegramInitDataValidator = telegramInitDataValidator;
        this.telegramLoginService = telegramLoginService;
        this.rateLimiter = rateLimiter;
    }

    @PostMapping("/request-code")
    public ResponseEntity<Map<String, String>> requestCode(@Valid @RequestBody RequestCodeRequest request) {
        // In dev mode (no MAIL_USERNAME configured) devCode is returned instead of emailing the OTP.
        String devCode = authService.requestCode(request.getEmail());

        Map<String, String> body = new HashMap<>();
        body.put("message", "OTP sent to " + request.getEmail());
        if (devCode != null) {
            body.put("devCode", devCode);
        }
        return ResponseEntity.ok(body);
    }

    @PostMapping("/verify-code")
    public ResponseEntity<AuthResponse> verifyCode(HttpServletRequest http, @Valid @RequestBody VerifyCodeRequest request) {
        rateLimiter.check(http, "verify-code", 30, TEN_MINUTES);
        AuthResponse response = authService.verifyCode(request.getEmail(), request.getCode());
        return ResponseEntity.ok(response);
    }

    @PostMapping("/password")
    public ResponseEntity<AuthResponse> password(HttpServletRequest http, @Valid @RequestBody PasswordLoginRequest request) {
        rateLimiter.check(http, "password", 20, TEN_MINUTES);
        return ResponseEntity.ok(passwordService.login(request.email(), request.password()));
    }

    /** Browser sign-in, step 1: a one-time link to the bot. */
    @PostMapping("/telegram/start")
    public ResponseEntity<TelegramLoginService.LoginStart> telegramStart(HttpServletRequest http) {
        rateLimiter.check(http, "telegram-start", 60, TEN_MINUTES);
        return ResponseEntity.ok(telegramLoginService.start());
    }

    /** Step 2: polled by the browser until the person confirms the sign-in in the bot. */
    @PostMapping("/telegram/status")
    public ResponseEntity<TelegramLoginService.LoginStatus> telegramStatus(@Valid @RequestBody TelegramStatusRequest request) {
        return ResponseEntity.ok(telegramLoginService.poll(request.token()));
    }

    /** Telegram Mini App sign-in: the signed initData proves who the Telegram user is. */
    @PostMapping("/telegram")
    public ResponseEntity<AuthResponse> telegram(@Valid @RequestBody TelegramAuthRequest request) {
        TelegramInitDataValidator.TelegramUser user = telegramInitDataValidator.validate(request.getInitData());
        return ResponseEntity.ok(authService.loginWithTelegram(user.id(), user.displayName()));
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refresh(@Valid @RequestBody RefreshTokenRequest request) {
        AuthResponse response = authService.refresh(request.getRefreshToken());
        return ResponseEntity.ok(response);
    }
}

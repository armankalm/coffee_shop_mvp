package com.coffeeshop.app.domain;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/** One-time sign-in: browser → bot link → «Войти» in the bot → browser picks up the session. */
@Entity
@Table(name = "telegram_login_tokens")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class TelegramLoginToken {

    /** SHA-256 of the token, hex. */
    @Id
    @Column(name = "token_hash", length = 64)
    private String tokenHash;

    @Column(name = "telegram_id")
    private Long telegramId;

    @Column(name = "telegram_name")
    private String telegramName;

    @Column(name = "confirmed_at")
    private Instant confirmedAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;
}

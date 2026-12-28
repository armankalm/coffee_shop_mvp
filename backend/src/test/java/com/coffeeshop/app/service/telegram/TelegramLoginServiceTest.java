package com.coffeeshop.app.service.telegram;

import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.dto.auth.AuthResponse;
import com.coffeeshop.app.repository.TelegramLoginTokenRepository;
import com.coffeeshop.app.service.AuthService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@DataJpaTest
@ActiveProfiles("test")
class TelegramLoginServiceTest {

    @Autowired private TelegramLoginTokenRepository tokens;
    private final AuthService authService = mock(AuthService.class);
    private TelegramLoginService service;

    @BeforeEach
    void setUp() {
        service = new TelegramLoginService(tokens, authService);
        service.setBotUsername("coffee_bot");
        when(authService.loginWithTelegram(42L, "Иван")).thenReturn(new AuthResponse("a", "r", "tg42@telegram.user", "USER"));
    }

    @Test
    void sessionIsIssuedOnceAndOnlyAfterConfirmation() {
        var start = service.start();
        assertThat(start.botUrl()).isEqualTo("https://t.me/coffee_bot?start=login_" + start.token());
        assertThat(service.poll(start.token()).status()).isEqualTo("pending");
        assertThat(tokens.findById(start.token())).as("the token itself is not stored").isEmpty();

        assertThat(service.confirm(start.token(), 42L, "Иван")).isTrue();
        assertThat(service.confirm(start.token(), 66L, "Чужой")).as("cannot be confirmed twice").isFalse();
        tokens.flush();
        clear();

        assertThat(service.poll(start.token()).auth().getAccessToken()).isEqualTo("a");
        clear();
        assertThat(service.poll(start.token()).status()).isEqualTo("expired");
    }

    @Test
    void unknownTokenIsExpired_andLoginNeedsAConnectedBot() {
        assertThat(service.poll("nope").status()).isEqualTo("expired");
        assertThat(service.isPending("nope")).isFalse();
        service.setBotUsername("");
        assertThatThrownBy(service::start).isInstanceOf(ApiException.class);
    }

    @Autowired private jakarta.persistence.EntityManager em;

    private void clear() {
        em.clear();
    }
}

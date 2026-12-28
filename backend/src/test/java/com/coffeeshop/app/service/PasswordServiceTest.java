package com.coffeeshop.app.service;

import com.coffeeshop.app.config.ApiException;
import com.coffeeshop.app.domain.*;
import com.coffeeshop.app.dto.auth.AuthResponse;
import com.coffeeshop.app.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PasswordServiceTest {

    @Mock private UserRepository userRepository;
    @Mock private AuthService authService;
    private PasswordService service;
    private User user;

    @BeforeEach
    void setUp() {
        service = new PasswordService(userRepository, authService);
        user = User.builder().id(1L).email("a@b.kz").role(RefUserRole.builder().code("USER").build()).build();
        lenient().when(userRepository.findByEmailWithRole("a@b.kz")).thenReturn(Optional.of(user));
        lenient().when(authService.issueTokens(user)).thenReturn(new AuthResponse("a", "r", "a@b.kz", "USER"));
    }

    @Test
    void setPassword_revokesSessionsAndAllowsLogin() {
        service.set(user, "correct horse");

        assertThat(user.getTokenVersion()).isEqualTo(1);
        assertThat(service.login(" A@B.kz ", "correct horse").getAccessToken()).isEqualTo("a");
    }

    @Test
    void login_locksAfterFiveFailures_evenForTheRightPassword() {
        service.set(user, "correct horse");
        for (int i = 0; i < PasswordService.MAX_ATTEMPTS; i++) {
            assertThatThrownBy(() -> service.login("a@b.kz", "wrong")).hasMessageContaining("Неверный логин");
        }

        assertThatThrownBy(() -> service.login("a@b.kz", "correct horse")).hasMessageContaining("Слишком много");
        verify(authService, never()).issueTokens(user);
    }

    @Test
    void login_accountWithoutPassword_looksLikeAWrongPassword() {
        when(userRepository.findByEmailWithRole("x@y.kz")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.login("a@b.kz", "anything")).hasMessage("Неверный логин или пароль");
        assertThatThrownBy(() -> service.login("x@y.kz", "anything")).hasMessage("Неверный логин или пароль");
    }

    @Test
    void changeOwn_requiresTheCurrentPassword() {
        service.changeOwn("a@b.kz", null, "first password");
        assertThatThrownBy(() -> service.changeOwn("a@b.kz", null, "second password")).isInstanceOf(ApiException.class);
        service.changeOwn("a@b.kz", "first password", "second password");

        assertThat(service.login("a@b.kz", "second password")).isNotNull();
    }

    @Test
    void set_rejectsShortAndTruncatedPasswords() {
        assertThatThrownBy(() -> service.set(user, "short")).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.set(user, "п".repeat(40))).isInstanceOf(ApiException.class);
    }
}

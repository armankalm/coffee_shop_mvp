package com.coffeeshop.app.controller;

import com.coffeeshop.app.repository.UserRepository;
import com.coffeeshop.app.security.AccountStatus;
import com.coffeeshop.app.security.JwtTokenProvider;
import com.coffeeshop.app.service.ManageService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.Optional;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Uses real tokens, so it also covers JwtAuthFilter: the database decides, not the token. */
@WebMvcTest(ManageController.class)
@Import({com.coffeeshop.app.config.SecurityConfig.class,
         com.coffeeshop.app.config.GlobalExceptionHandler.class,
         com.coffeeshop.app.security.JwtAuthFilter.class,
         com.coffeeshop.app.security.JwtTokenProvider.class,
         com.coffeeshop.app.security.JwtProperties.class})
class ManageControllerTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtTokenProvider tokens;
    @MockBean private ManageService service;
    @MockBean private UserRepository userRepository;

    private int blockCompany(AccountStatus account, String tokenRole, int tokenVersion) throws Exception {
        when(userRepository.findAccountStatus("p@t.kz")).thenReturn(Optional.ofNullable(account));
        return mockMvc.perform(post("/api/manage/companies/1/block")
                        .header("Authorization", "Bearer " + tokens.generateAccessToken("p@t.kz", tokenRole, tokenVersion))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andReturn().getResponse().getStatus();
    }

    @Test
    void onlyActiveSuperAdminsBlockNetworks() throws Exception {
        assertStatus(204, new AccountStatus("SUPER_ADMIN", null, null, 0), "SUPER_ADMIN", 0);
        assertStatus(403, new AccountStatus("ADMIN", null, null, 0), "ADMIN", 0);
        // Demoted: the old token still says SUPER_ADMIN.
        assertStatus(403, new AccountStatus("USER", null, null, 0), "SUPER_ADMIN", 0);
        assertStatus(401, new AccountStatus("SUPER_ADMIN", Instant.now(), null, 0), "SUPER_ADMIN", 0);
        assertStatus(401, new AccountStatus("ADMIN", null, Instant.now(), 0), "ADMIN", 0);
        // Password changed: older tokens are revoked.
        assertStatus(401, new AccountStatus("SUPER_ADMIN", null, null, 1), "SUPER_ADMIN", 0);
        assertStatus(401, null, "SUPER_ADMIN", 0);
        verify(service, times(1)).blockCompany("p@t.kz", 1L, null);
    }

    private void assertStatus(int expected, AccountStatus account, String role, int version) throws Exception {
        org.assertj.core.api.Assertions.assertThat(blockCompany(account, role, version)).isEqualTo(expected);
    }

    @Test
    void networkAdminListsUsers_managerDoesNot() throws Exception {
        for (var entry : java.util.Map.of("ADMIN", 200, "MANAGER", 403).entrySet()) {
            when(userRepository.findAccountStatus("p@t.kz"))
                    .thenReturn(Optional.of(new AccountStatus(entry.getKey(), null, null, 0)));
            mockMvc.perform(get("/api/manage/users")
                            .header("Authorization", "Bearer " + tokens.generateAccessToken("p@t.kz", entry.getKey(), 0)))
                    .andExpect(status().is(entry.getValue()));
        }
    }
}

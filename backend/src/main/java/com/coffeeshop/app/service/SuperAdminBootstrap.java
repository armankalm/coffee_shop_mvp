package com.coffeeshop.app.service;

import com.coffeeshop.app.domain.User;
import com.coffeeshop.app.repository.RefUserRoleRepository;
import com.coffeeshop.app.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Locale;

/** Creates the first super admin from SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD while the system has none. */
@Component
public class SuperAdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SuperAdminBootstrap.class);

    private final UserRepository userRepository;
    private final RefUserRoleRepository roleRepository;
    private final PasswordService passwordService;
    private final String email;
    private final String password;

    public SuperAdminBootstrap(UserRepository userRepository,
                               RefUserRoleRepository roleRepository,
                               PasswordService passwordService,
                               @Value("${app.super-admin.email:}") String email,
                               @Value("${app.super-admin.password:}") String password) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordService = passwordService;
        this.email = email.toLowerCase(Locale.ROOT).trim();
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (email.isBlank() || userRepository.existsByRoleCode("SUPER_ADMIN")) {
            return;
        }
        User user = userRepository.findByEmail(email).orElseGet(() -> User.builder().email(email).build());
        user.setRole(roleRepository.findByCode("SUPER_ADMIN").orElseThrow());
        user.setCompany(null);
        if (!password.isBlank()) {
            passwordService.set(user, password);
        }
        userRepository.save(user);
        log.info("Created the first super admin: {}", email);
    }
}

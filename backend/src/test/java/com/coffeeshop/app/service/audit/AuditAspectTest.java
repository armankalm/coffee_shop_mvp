package com.coffeeshop.app.service.audit;

import com.coffeeshop.app.config.AccessDeniedException;
import com.coffeeshop.app.domain.*;
import com.coffeeshop.app.repository.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.*;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.*;

@DataJpaTest
@ActiveProfiles("test")
@Import(AdminActionService.class)
class AuditAspectTest {

    @Autowired private AdminActionService service;
    @Autowired private CompanyRepository companies;
    @Autowired private UserRepository users;
    @Autowired private RefUserRoleRepository roles;

    private Company own;
    private Company other;
    private Endpoints endpoints;

    static class Endpoints {
        CompanyRepository companies;

        @Audited(value = "Переименование", target = Audited.Target.COMPANY)
        public void rename(Long id, String name) {
            companies.findById(id).orElseThrow().setName(name);
        }

        @Audited(value = "Создание", target = Audited.Target.COMPANY)
        public Company create(String name) {
            return companies.save(Company.builder().name(name).build());
        }

        @Audited(value = "Пароль", target = Audited.Target.USER)
        public void password(Long id, String password) {}

        @Audited(value = "Отказ", target = Audited.Target.COMPANY)
        public void fail(Long id) {
            throw new AccessDeniedException("no");
        }
    }

    @BeforeEach
    void setUp() {
        own = companies.save(Company.builder().name("Own").build());
        other = companies.save(Company.builder().name("Other").build());
        person("admin@t.kz", "ADMIN", own);
        person("super@t.kz", "SUPER_ADMIN", null);
        SecurityContextHolder.getContext()
                .setAuthentication(new UsernamePasswordAuthenticationToken("super@t.kz", null));
        Endpoints target = new Endpoints();
        target.companies = companies;
        AspectJProxyFactory factory = new AspectJProxyFactory(target);
        factory.setProxyTargetClass(true);
        factory.addAspect(new AuditAspect(service, new ObjectMapper().findAndRegisterModules()));
        endpoints = factory.getProxy();
        endpoints.companies = companies;
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private User person(String email, String role, Company company) {
        RefUserRole saved = roles.save(RefUserRole.builder().code(role).nameRu(role).nameEn(role).build());
        return users.save(User.builder().email(email).role(saved).company(company).build());
    }

    @Test
    void recordsWhatChangedAndHidesOtherNetworks() {
        endpoints.rename(own.getId(), "Renamed");
        endpoints.rename(other.getId(), "Secret");

        assertThat(service.list("super@t.kz", null, 0).items()).hasSize(2);
        // Asking for another network does not help a network admin.
        var visible = service.list("admin@t.kz", other.getId(), 0).items();
        assertThat(visible).hasSize(1);
        assertThat(visible.get(0).details()).isEqualTo("Название: Own → Renamed");
        assertThat(visible.get(0).target()).isEqualTo("Renamed");
        assertThat(visible.get(0).actorEmail()).isEqualTo("super@t.kz");
        assertThat(visible.get(0).actorRole()).isEqualTo("SUPER_ADMIN");
    }

    @Test
    void recordsCreatedObjects() {
        endpoints.create("New");
        var entry = service.list("super@t.kz", null, 0).items().get(0);
        assertThat(entry.target()).isEqualTo("New");
        assertThat(entry.details()).contains("Название: New").doesNotContain("→");
    }

    @Test
    void neverStoresPasswordsNorFailedCalls() {
        User barista = person("b@t.kz", "BARISTA", own);
        endpoints.password(barista.getId(), "top-secret");
        assertThatThrownBy(() -> endpoints.fail(own.getId())).isInstanceOf(AccessDeniedException.class);

        var items = service.list("admin@t.kz", null, 0).items();
        assertThat(items).hasSize(1);
        assertThat(items.get(0).target()).isEqualTo("b@t.kz");
        assertThat(items.get(0).toString()).doesNotContain("top-secret");
    }
}

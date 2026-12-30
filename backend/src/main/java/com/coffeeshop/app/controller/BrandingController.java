package com.coffeeshop.app.controller;

import com.coffeeshop.app.service.audit.Audited;
import com.coffeeshop.app.service.audit.Audited.Target;
import com.coffeeshop.app.domain.Branding;
import com.coffeeshop.app.service.BrandingService;
import com.coffeeshop.app.service.FileStorageService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.util.Map;

@RestController
@RequestMapping("/api/branding")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN','MANAGER')")
public class BrandingController {
    private final BrandingService service;
    private final FileStorageService images;

    @GetMapping
    public BrandingService.Settings settings(Authentication auth, @RequestParam(required = false) Long companyId) {
        return service.settings(auth.getName(), companyId);
    }

    @PutMapping("/{id}/enabled")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    @Audited(value = "Доступ к брендингу", target = Target.COMPANY)
    public void enable(Authentication auth, @PathVariable Long id, @RequestBody boolean enabled) {
        service.enable(auth.getName(), id, enabled);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    @Audited(value = "Оформление сети", target = Target.COMPANY)
    public void save(Authentication auth, @PathVariable Long id, @Valid @RequestBody Branding branding) {
        service.save(auth.getName(), id, branding);
    }

    @PutMapping("/{id}/shops/{shopId}")
    @Audited(value = "Оформление кофейни", target = Target.SHOP, id = "shopId")
    public void saveBranch(Authentication auth, @PathVariable Long id, @PathVariable Long shopId,
                           @Valid @RequestBody Branding.Content content) {
        service.saveBranch(auth.getName(), id, shopId, content);
    }

    @PostMapping("/{id}/images")
    public Map<String, String> upload(Authentication auth, @PathVariable Long id,
                                      @RequestParam MultipartFile file) throws IOException {
        service.requireEnabled(auth.getName(), id);
        if (file.isEmpty() || file.getSize() > 5 * 1024 * 1024) throw new IllegalArgumentException("Изображение до 5 МБ");
        return Map.of("path", images.store(file));
    }
}

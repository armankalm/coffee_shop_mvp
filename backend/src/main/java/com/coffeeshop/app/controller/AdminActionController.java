package com.coffeeshop.app.controller;

import com.coffeeshop.app.service.audit.AdminActionService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

/** History of admin actions: all networks for super admins, their own for network admins. */
@RestController
@RequestMapping("/api/manage/actions")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN')")
public class AdminActionController {

    private final AdminActionService service;

    @GetMapping
    public AdminActionService.ActionPage list(Authentication auth,
                                              @RequestParam(name = "companyId", required = false) Long companyId,
                                              @RequestParam(name = "page", defaultValue = "0") int page) {
        return service.list(auth.getName(), companyId, page);
    }
}

package com.coffeeshop.app.controller;

import com.coffeeshop.app.dto.loyalty.LoyaltyDtos.MyCard;
import com.coffeeshop.app.dto.loyalty.LoyaltyDtos.ScanRequest;
import com.coffeeshop.app.dto.loyalty.LoyaltyDtos.ScannedCard;
import com.coffeeshop.app.service.LoyaltyService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/loyalty")
public class LoyaltyController {

    private final LoyaltyService loyaltyService;

    public LoyaltyController(LoyaltyService loyaltyService) {
        this.loyaltyService = loyaltyService;
    }

    @GetMapping("/me")
    public MyCard myCard(Authentication authentication) {
        return loyaltyService.myCard(authentication.getName());
    }

    /** POST keeps the card number out of URLs and access logs. */
    @PostMapping("/scan")
    @PreAuthorize("hasAnyRole('BARISTA', 'MANAGER', 'ADMIN')")
    public ScannedCard scan(@Valid @RequestBody ScanRequest request) {
        return loyaltyService.scan(request.code());
    }
}

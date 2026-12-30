package com.coffeeshop.app.controller;

import com.coffeeshop.app.service.RankService;
import com.coffeeshop.app.service.RankService.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/ranks")
@RequiredArgsConstructor
public class RankController {
    private final RankService ranks;

    @GetMapping("/me")
    public Progress progress(Authentication auth, @RequestParam(required=false) Long shopId,
                             @RequestParam(defaultValue="false") boolean details) {
        return ranks.progress(auth.getName(),shopId,details);
    }

    public record Invite(@NotNull UUID code) {}
    public record Review(@Positive long orderId, @Min(1) @Max(5) int stars, @NotNull @Size(max=500) String feedback) {}
    public record Card(@NotBlank @Size(max=20) String code, @Valid Perk redeem) {}

    @PostMapping("/invite")
    public void invite(Authentication auth, @Valid @RequestBody Invite input) {
        ranks.invite(auth.getName(),input.code);
    }

    @PostMapping("/review")
    public void review(Authentication auth, @Valid @RequestBody Review input) {
        ranks.review(auth.getName(),input.orderId,input.stars,input.feedback);
    }

    @GetMapping("/{shop}/settings")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public Settings settings(Authentication auth,@PathVariable long shop) {
        return ranks.settings(auth.getName(),shop);
    }

    @PutMapping("/{shop}/settings")
    @PreAuthorize("hasAnyRole('ADMIN','SUPER_ADMIN')")
    public void save(Authentication auth,@PathVariable long shop,@Valid @RequestBody Program input) {
        ranks.save(auth.getName(),shop,input);
    }

    @PostMapping("/{shop}/card")
    @PreAuthorize("hasAnyRole('BARISTA','MANAGER','ADMIN','SUPER_ADMIN')")
    public List<Perk> card(Authentication auth,@PathVariable long shop,@Valid @RequestBody Card input) {
        return ranks.available(auth.getName(),shop,input.code,input.redeem);
    }
}

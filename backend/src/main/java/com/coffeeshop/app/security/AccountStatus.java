package com.coffeeshop.app.security;

import java.time.Instant;

/** Live account state checked on every authenticated request, so blocks and role changes apply immediately. */
public record AccountStatus(String role, Instant userBlockedAt, Instant companyBlockedAt, int tokenVersion) {

    public boolean accepts(int version) {
        return userBlockedAt == null && companyBlockedAt == null && tokenVersion == version;
    }
}

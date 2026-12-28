package com.coffeeshop.app.security;

import com.coffeeshop.app.config.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** In-memory fixed-window limit per client IP for the public sign-in endpoints (the app runs as one instance). */
@Component
public class RequestRateLimiter {

    private static final int MAX_TRACKED = 10_000;

    private record Window(long startedAt, int count) {}

    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    public void check(HttpServletRequest request, String action, int limit, long windowMillis) {
        long now = System.currentTimeMillis();
        if (windows.size() > MAX_TRACKED) {
            windows.values().removeIf(w -> now - w.startedAt() > windowMillis);
        }
        Window window = windows.merge(action + ":" + clientIp(request), new Window(now, 1), (old, fresh) ->
                now - old.startedAt() > windowMillis ? fresh : new Window(old.startedAt(), old.count() + 1));
        if (window.count() > limit) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "Слишком много попыток. Попробуйте позже.");
        }
    }

    /** The last X-Forwarded-For entry is the one added by our own reverse proxy; earlier ones can be forged. */
    private static String clientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded == null || forwarded.isBlank()) {
            return request.getRemoteAddr();
        }
        return forwarded.substring(forwarded.lastIndexOf(',') + 1).trim();
    }
}

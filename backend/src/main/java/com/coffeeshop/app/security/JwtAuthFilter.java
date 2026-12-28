package com.coffeeshop.app.security;

import com.coffeeshop.app.repository.UserRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(JwtAuthFilter.class);
    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtTokenProvider tokenProvider;
    private final UserRepository userRepository;

    public JwtAuthFilter(JwtTokenProvider tokenProvider, UserRepository userRepository) {
        this.tokenProvider = tokenProvider;
        this.userRepository = userRepository;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String token = extractToken(request);

        if (StringUtils.hasText(token) && tokenProvider.validateToken(token) && !tokenProvider.isRefreshToken(token)) {
            String email = tokenProvider.getEmailFromToken(token);
            int version = tokenProvider.getVersionFromToken(token);
            // The role comes from the database, not from the token: blocks, dismissals and
            // role changes must apply at once, not when the access token expires.
            userRepository.findAccountStatus(email)
                    .filter(account -> account.accepts(version))
                    .ifPresent(account -> {
                        SecurityContextHolder.getContext().setAuthentication(
                                new UsernamePasswordAuthenticationToken(email, null, authorities(account.role())));
                        log.debug("Set authentication for user: {}", email);
                    });
        }

        filterChain.doFilter(request, response);
    }

    /** A super admin can do everything a network admin can. */
    private static List<SimpleGrantedAuthority> authorities(String role) {
        var own = new SimpleGrantedAuthority("ROLE_" + role);
        return "SUPER_ADMIN".equals(role) ? List.of(own, new SimpleGrantedAuthority("ROLE_ADMIN")) : List.of(own);
    }

    private String extractToken(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        if (StringUtils.hasText(header) && header.startsWith(BEARER_PREFIX)) {
            return header.substring(BEARER_PREFIX.length());
        }
        // SSE fallback: the browser EventSource API cannot send custom headers,
        // so streaming endpoints pass the access token as a query parameter.
        String queryToken = request.getParameter("access_token");
        if (StringUtils.hasText(queryToken)) {
            return queryToken;
        }
        return null;
    }
}

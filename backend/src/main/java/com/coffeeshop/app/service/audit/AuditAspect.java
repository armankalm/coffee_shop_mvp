package com.coffeeshop.app.service.audit;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.function.Supplier;

/**
 * Records {@link Audited} calls by comparing the target before and after. Request bodies are never stored,
 * so passwords cannot leak into the history. A failure to record is logged and does not fail the action.
 */
@Aspect
@Component
public class AuditAspect {

    private static final Logger log = LoggerFactory.getLogger(AuditAspect.class);

    private final AdminActionService actions;
    private final ObjectMapper json;

    public AuditAspect(AdminActionService actions, ObjectMapper json) {
        this.actions = actions;
        this.json = json;
    }

    @Around("@annotation(audited)")
    public Object record(ProceedingJoinPoint call, Audited audited) throws Throwable {
        Long id = idArgument(call, audited.id());
        Snapshot before = quietly(() -> actions.snapshot(audited.target(), id));
        Object result = call.proceed();
        quietly(() -> {
            JsonNode body = json.valueToTree(result instanceof ResponseEntity<?> r ? r.getBody() : result);
            Long targetId = id != null ? id : body != null && body.hasNonNull("id") ? body.get("id").asLong() : null;
            String fallbackName = body != null && body.hasNonNull("nameRu") ? body.get("nameRu").asText()
                    : targetId != null ? "№" + targetId : null;
            actions.record(SecurityContextHolder.getContext().getAuthentication().getName(), audited.value(),
                    fallbackName, before, actions.snapshot(audited.target(), targetId));
            return null;
        });
        return result;
    }

    private static Long idArgument(ProceedingJoinPoint call, String name) {
        int index = Arrays.asList(((MethodSignature) call.getSignature()).getParameterNames()).indexOf(name);
        return index < 0 ? null : (Long) call.getArgs()[index];
    }

    private static <T> T quietly(Supplier<T> step) {
        try {
            return step.get();
        } catch (RuntimeException e) {
            log.error("Admin action history: {}", e.getMessage(), e);
            return null;
        }
    }
}

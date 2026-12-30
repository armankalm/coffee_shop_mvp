package com.coffeeshop.app.service.audit;

import java.lang.annotation.*;

/** A controller method whose successful calls go to the admin action history; see {@link AuditAspect}. */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface Audited {

    enum Target { COMPANY, SHOP, USER, PRODUCT, TOPPING, CITY, OTHER }

    /** Shown in the history as is. */
    String value();

    Target target();

    /** Name of the method parameter with the target's id; methods without it create the target. */
    String id() default "id";
}

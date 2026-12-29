package com.coffeeshop.app.dto.admin;

import jakarta.validation.constraints.NotNull;

/** {@code available = false} puts a product or a topping on the stop list. */
public record AvailabilityRequest(@NotNull Boolean available) {}

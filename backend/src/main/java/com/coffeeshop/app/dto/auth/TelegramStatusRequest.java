package com.coffeeshop.app.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record TelegramStatusRequest(@NotBlank @Size(max = 64) String token) {
}

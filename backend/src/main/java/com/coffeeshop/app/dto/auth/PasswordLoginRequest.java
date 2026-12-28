package com.coffeeshop.app.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PasswordLoginRequest(@NotBlank @Size(max = 255) String email,
                                   @NotBlank @Size(max = 200) String password) {
}

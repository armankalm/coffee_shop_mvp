package com.coffeeshop.app.dto.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** {@code currentPassword} is required only when the account already has a password. */
public record ChangePasswordRequest(@Size(max = 200) String currentPassword,
                                    @NotBlank @Size(max = 200) String newPassword) {
}

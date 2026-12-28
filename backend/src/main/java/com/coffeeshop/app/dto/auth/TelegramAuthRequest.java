package com.coffeeshop.app.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Raw {@code Telegram.WebApp.initData} query string from the Mini App. */
public class TelegramAuthRequest {

    @NotBlank
    @Size(max = 4096)
    private String initData;

    public String getInitData() { return initData; }
    public void setInitData(String initData) { this.initData = initData; }
}

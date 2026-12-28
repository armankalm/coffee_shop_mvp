package com.coffeeshop.app.service.telegram;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import jakarta.annotation.PreDestroy;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Telegram bot that opens the app as a Mini App. Uses long polling against the Bot API,
 * so it works locally and on Render without a public webhook endpoint.
 * Disabled when TELEGRAM_BOT_TOKEN is empty. The Mini App URL must be HTTPS (TELEGRAM_WEBAPP_URL,
 * falls back to app.frontend-url).
 */
@Service
public class TelegramBotService {

    private static final Logger log = LoggerFactory.getLogger(TelegramBotService.class);
    private static final int POLL_TIMEOUT_SECONDS = 30;
    private static final String LOGIN_COMMAND = "/start " + TelegramLoginService.START_PREFIX;
    private static final String LOGIN_CALLBACK = "l:";
    private static final Pattern RETRY_AFTER = Pattern.compile("\"retry_after\"\\s*:\\s*(\\d+)");

    private final TelegramLoginService loginService;
    private final String token;
    private final String webAppUrl;
    private final RestClient restClient;
    private volatile boolean running;
    private Thread pollingThread;

    public TelegramBotService(RestClient.Builder restClientBuilder,
                              TelegramLoginService loginService,
                              @Value("${app.telegram.api-url:https://api.telegram.org}") String apiUrl,
                              @Value("${app.telegram.bot-token:}") String token,
                              @Value("${app.telegram.webapp-url:}") String webAppUrl,
                              @Value("${app.frontend-url:}") String frontendUrl) {
        this.loginService = loginService;
        this.token = token.trim();
        this.webAppUrl = (webAppUrl.isBlank() ? frontendUrl : webAppUrl).trim();
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(10_000);
        requestFactory.setReadTimeout((POLL_TIMEOUT_SECONDS + 15) * 1000);
        this.restClient = restClientBuilder.clone()
                .requestFactory(requestFactory)
                .baseUrl(apiUrl + "/bot" + this.token)
                .build();
    }

    @EventListener(ApplicationReadyEvent.class)
    public void start() {
        if (token.isBlank()) {
            log.info("Telegram bot disabled: TELEGRAM_BOT_TOKEN is not set");
            return;
        }
        if (!webAppUrl.startsWith("https://")) {
            log.warn("Telegram bot: Mini App URL '{}' is not HTTPS, Telegram will reject the web_app button. "
                    + "Set TELEGRAM_WEBAPP_URL", webAppUrl);
        }
        running = true;
        pollingThread = new Thread(this::pollLoop, "telegram-bot-polling");
        pollingThread.setDaemon(true);
        pollingThread.start();
    }

    @PreDestroy
    public void stop() {
        running = false;
        if (pollingThread != null) {
            pollingThread.interrupt();
        }
    }

    private void pollLoop() {
        while (running) {
            try {
                // Polling and a webhook are mutually exclusive in the Bot API.
                loginService.setBotUsername(call("getMe", Map.of()).path("result").path("username").asText());
                call("deleteWebhook", Map.of("drop_pending_updates", false));
                call("setChatMenuButton", Map.of("menu_button", Map.of(
                        "type", "web_app",
                        "text", "Меню",
                        "web_app", Map.of("url", webAppUrl))));
                log.info("Telegram bot started, Mini App URL: {}", webAppUrl);
                break;
            } catch (Exception e) {
                log.warn("Telegram bot setup failed, retrying: {}", e.getMessage());
                sleepQuietly(retryDelayMillis(e));
            }
        }

        long offset = 0;
        while (running) {
            try {
                JsonNode response = call("getUpdates", Map.of(
                        "offset", offset,
                        "timeout", POLL_TIMEOUT_SECONDS,
                        "allowed_updates", List.of("message", "callback_query")));
                for (JsonNode update : response.path("result")) {
                    offset = update.path("update_id").asLong() + 1;
                    try {
                        handleUpdate(update);
                    } catch (Exception e) {
                        // One bad update (e.g. the user blocked the bot) must not drop the rest of the batch.
                        log.warn("Telegram update failed: {}", e.getMessage());
                    }
                }
            } catch (Exception e) {
                if (!running) {
                    return;
                }
                log.warn("Telegram polling error: {}", e.getMessage());
                sleepQuietly(retryDelayMillis(e));
            }
        }
    }

    private void handleUpdate(JsonNode update) {
        if (update.has("callback_query")) {
            handleCallback(update.path("callback_query"));
            return;
        }
        JsonNode message = update.path("message");
        if (message.isMissingNode()) {
            return;
        }
        long chatId = message.path("chat").path("id").asLong();
        String text = message.path("text").asText("");
        if (text.startsWith(LOGIN_COMMAND)) {
            askLoginConfirmation(chatId, text.substring(LOGIN_COMMAND.length()).trim());
            return;
        }
        String firstName = message.path("from").path("first_name").asText("");
        String greeting = firstName.isBlank() ? "Привет!" : "Привет, " + firstName + "!";

        call("sendMessage", Map.of(
                "chat_id", chatId,
                "text", greeting + " ☕\nЗакажите кофе заранее и заберите без очереди.",
                "reply_markup", Map.of("inline_keyboard", List.of(List.of(Map.of(
                        "text", "Открыть кофейню",
                        "web_app", Map.of("url", webAppUrl)))))));
    }

    private void askLoginConfirmation(long chatId, String loginToken) {
        if (!loginService.isPending(loginToken)) {
            call("sendMessage", Map.of("chat_id", chatId,
                    "text", "Ссылка для входа устарела. Нажмите «Войти через Telegram» на сайте ещё раз."));
            return;
        }
        call("sendMessage", Map.of(
                "chat_id", chatId,
                "text", "Войти в Coffee Shop?\n\nПодтверждайте, только если вы сами только что нажали «Войти» на сайте.",
                "reply_markup", Map.of("inline_keyboard", List.of(List.of(Map.of(
                        "text", "✅ Войти",
                        "callback_data", LOGIN_CALLBACK + loginToken))))));
    }

    private void handleCallback(JsonNode callback) {
        String data = callback.path("data").asText("");
        if (!data.startsWith(LOGIN_CALLBACK)) {
            return;
        }
        JsonNode from = callback.path("from");
        String name = (from.path("first_name").asText("") + " " + from.path("last_name").asText("")).trim();
        boolean confirmed = loginService.confirm(data.substring(LOGIN_CALLBACK.length()), from.path("id").asLong(),
                name.isEmpty() ? from.path("username").asText("") : name);

        call("answerCallbackQuery", Map.of(
                "callback_query_id", callback.path("id").asText(),
                "text", confirmed ? "Готово" : "Ссылка устарела"));
        JsonNode message = callback.path("message");
        call("editMessageText", Map.of(
                "chat_id", message.path("chat").path("id").asLong(),
                "message_id", message.path("message_id").asLong(),
                "text", confirmed ? "✅ Вход подтверждён. Вернитесь на сайт." : "Ссылка для входа устарела."));
    }

    private JsonNode call(String method, Map<String, ?> body) {
        return restClient.post()
                .uri("/{method}", method)
                .body(body)
                .retrieve()
                .body(JsonNode.class);
    }

    /** Honors the Bot API's 429 "retry_after" hint, otherwise waits 5 s. */
    private static long retryDelayMillis(Exception e) {
        if (e instanceof RestClientResponseException rce && rce.getStatusCode().value() == 429) {
            Matcher m = RETRY_AFTER.matcher(rce.getResponseBodyAsString());
            if (m.find()) {
                return (Long.parseLong(m.group(1)) + 1) * 1000;
            }
        }
        return 5_000;
    }

    private static void sleepQuietly(long millis) {
        try {
            Thread.sleep(millis);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}

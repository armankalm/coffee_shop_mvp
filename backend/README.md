# Coffee Shop System

Система управления кофейней с REST API на Spring Boot.

## Возможности

- Аутентификация по email + OTP (одноразовый код)
- JWT токены (access + refresh)
- Вход также через Google, Telegram и по паролю (необязателен)
- Сети кофеен (`companies`): сотрудники видят только кофейни своей сети
- Роли: USER, BARISTA, MANAGER, ADMIN (своя сеть), SUPER_ADMIN (все сети)
- Выбор кофейни и создание заказов с кастомизацией (топинги)
- Сохранение любимых комбинаций напитков
- Оплата через Kaspi и Stripe
- Печать заказов на термопринтере (ESC/POS)
- Справочники городов с группировкой кофеен
- Справочники статусов, типов и категорий (управляемые через API)
- Автоматическая загрузка демо-данных (профиль `demo`)
- Админ-панель: управление заказами, меню, кофейнями, пользователями

## Стек

- Java 17 + Spring Boot 3.2
- PostgreSQL 16 + Flyway
- Spring Security + JWT
- Swagger/OpenAPI (springdoc)
- Docker + Docker Compose

## Быстрый старт

### Требования

- Docker и Docker Compose
- Java 17+ и Maven (для локальной разработки)

### 1. Клонировать репозиторий

```bash
git clone <repo-url>
cd coffee-shop-system
```

### 2. Настроить переменные окружения

```bash
cp .env.example .env
# Отредактировать .env под ваши настройки
```

### 3. Запустить через Docker Compose

Только база данных (для локальной разработки):
```bash
docker compose up postgres -d
```

Полный стек (приложение + база данных):
```bash
cp .env.production.example .env
# Заполнить все переменные в .env
docker compose up -d
```

### 4. Локальная разработка

```bash
# Запустить PostgreSQL
docker compose up postgres -d

# Запустить приложение
./mvnw spring-boot:run
```

Приложение доступно на: http://localhost:8080

Swagger UI: http://localhost:8080/swagger-ui.html

## Демо-данные

Для быстрого старта с тестовыми данными используйте профиль `demo`. При первом запуске система автоматически создаёт 5 городов, 10 кофеен, 50 товаров, 30 топингов, 5 тестовых пользователей, 20 заказов и 10 сохранённых комбинаций.

```bash
SPRING_PROFILES_ACTIVE=demo ./mvnw spring-boot:run
```

Или с Docker Compose:

```bash
SPRING_PROFILES_ACTIVE=demo docker compose up -d
```

Пересоздать демо-данные без перезапуска (требует роль MANAGER или ADMIN):

```
POST /api/admin/demo/reset
GET  /api/admin/demo/stats
```

> Эндпоинты `/api/admin/demo/*` доступны только при активном профиле `demo`.

## Тесты

```bash
./mvnw clean test
```

## API документация

После запуска приложения Swagger UI доступен по адресу:
http://localhost:8080/swagger-ui.html

OpenAPI JSON: http://localhost:8080/v3/api-docs

## Основные эндпоинты

### Аутентификация
- `POST /api/auth/request-code` — запрос OTP кода на email
- `POST /api/auth/verify-code` — верификация OTP, получение JWT
- `POST /api/auth/password` — вход по паролю (блокировка на 15 минут после 5 ошибок)
- `POST /api/auth/telegram/start`, `POST /api/auth/telegram/status` — вход в браузере через бота
- `PUT /api/users/me/password` — задать или сменить свой пароль
- `/api/manage/**` — сети, кофейни, сотрудники, блокировки (ADMIN — своя сеть, SUPER_ADMIN — всё)
- `POST /api/auth/refresh` — обновление access токена

### Города
- `GET /api/cities` — список активных городов
- `GET /api/cities/{id}/shops` — кофейни в городе

### Кофейни и меню
- `GET /api/shops` — список кофеен (сгруппировано по городу)
- `GET /api/shops/{id}` — детали кофейни
- `GET /api/shops/search?query=` — поиск кофеен
- `GET /api/products` — список товаров
- `GET /api/products/{id}` — товар с топингами
- `GET /api/toppings` — топинги (сгруппировано по типу)

### Заказы
- `POST /api/orders` — создать заказ
- `GET /api/orders` — список заказов пользователя
- `GET /api/orders/{id}` — детали заказа
- `POST /api/orders/{id}/cancel` — отменить заказ
- `POST /api/orders/{id}/pay` — оплатить заказ

### Избранное
- `POST /api/saved-combinations` — сохранить комбинацию
- `GET /api/saved-combinations` — список комбинаций
- `DELETE /api/saved-combinations/{id}` — удалить комбинацию
- `POST /api/favorites` — добавить в избранное
- `GET /api/favorites` — список избранного

### Оплата (вебхуки)
- `POST /api/payments/webhook/kaspi` — вебхук от Kaspi
- `POST /api/payments/webhook/stripe` — вебхук от Stripe

### Админ-панель
- `GET /api/admin/orders` — все заказы с фильтрами (`?statusCode=`, `?shopId=`)
- `PATCH /api/admin/orders/{id}/status` — изменить статус заказа
- `POST /api/admin/orders/{id}/print` — распечатать заказ
- `POST /api/admin/shops` — создать кофейню
- `PUT /api/admin/shops/{id}` — обновить кофейню
- `DELETE /api/admin/shops/{id}` — удалить кофейню
- `POST /api/admin/products` — создать товар
- `PUT /api/admin/products/{id}` — обновить товар
- `DELETE /api/admin/products/{id}` — удалить товар
- `POST /api/admin/toppings` — создать топинг
- `PUT /api/admin/toppings/{id}` — обновить топинг
- `DELETE /api/admin/toppings/{id}` — удалить топинг
- `GET /api/admin/users` — список пользователей
- `GET /api/admin/cities` — список городов
- `POST /api/admin/cities` — создать город
- `PUT /api/admin/cities/{id}` — обновить город
- `DELETE /api/admin/cities/{id}` — удалить город

### Справочники (SUPER_ADMIN)
- `GET/POST/PUT/DELETE /api/admin/reference/order-statuses` — статусы заказов
- `GET/POST/PUT/DELETE /api/admin/reference/shop-statuses` — статусы кофеен
- `GET/POST/PUT/DELETE /api/admin/reference/user-roles` — роли пользователей
- `GET/POST/PUT/DELETE /api/admin/reference/topping-types` — типы топингов
- `GET/POST/PUT/DELETE /api/admin/reference/product-categories` — категории товаров

## Переменные окружения

| Переменная | Описание | Пример |
|---|---|---|
| `DB_HOST` | Хост PostgreSQL | `localhost` |
| `DB_PORT` | Порт PostgreSQL | `5432` |
| `DB_NAME` | Имя базы данных | `coffeeshop_dev` |
| `DB_USERNAME` | Пользователь БД | `coffeeshop` |
| `DB_PASSWORD` | Пароль БД | `secret` |
| `JWT_SECRET` | Секрет для JWT (мин. 256 бит) | `...` |
| `JWT_ACCESS_EXPIRATION` | Время жизни access токена (мс) | `900000` |
| `JWT_REFRESH_EXPIRATION` | Время жизни refresh токена (мс) | `604800000` |
| `MAIL_HOST` | SMTP хост | `smtp.gmail.com` |
| `MAIL_PORT` | SMTP порт | `587` |
| `MAIL_USERNAME` | SMTP пользователь | `noreply@example.com` |
| `MAIL_PASSWORD` | SMTP пароль | `...` |
| `SERVER_PORT` | Порт сервера | `8080` |
| `SPRING_PROFILES_ACTIVE` | Профиль (`dev`, `prod` или `demo`) | `dev` |
| `PRINTER_HOST` | IP/хост термопринтера | `localhost` |
| `PRINTER_PORT` | TCP-порт принтера | `9100` |
| `PRINTER_ENABLED` | Включить принтер (`true`/`false`) | `false` |
| `PRINTER_TIMEOUT_MS` | Таймаут подключения к принтеру (мс) | `5000` |
| `AUTO_PRINT_ENABLED` | Автопечать при новом заказе | `false` |
| `KASPI_API_KEY` | API-ключ Kaspi Pay | `...` |
| `KASPI_MERCHANT_ID` | Merchant ID Kaspi Pay | `...` |
| `STRIPE_SECRET_KEY` | Секретный ключ Stripe | `sk_test_...` |
| `STRIPE_WEBHOOK_SECRET` | Секрет вебхука Stripe | `whsec_...` |

Полный список — в файле `.env.production.example`.

## Роли пользователей

| Роль | Описание |
|---|---|
| `USER` | Обычный пользователь: заказы, избранное, оплата |
| `BARISTA` | Просмотр и обновление статусов заказов |
| `MANAGER` | Управление меню, кофейнями, просмотр пользователей |
| `ADMIN` | Кофейни и сотрудники своей сети |
| `SUPER_ADMIN` | Все сети, блокировки, пароли, справочники |

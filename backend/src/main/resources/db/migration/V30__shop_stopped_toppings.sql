-- Toppings are shared by every network, but each shop runs out of them on its own:
-- a row here means the topping cannot be ordered in that shop right now.
CREATE TABLE shop_stopped_toppings (
    shop_id    BIGINT NOT NULL REFERENCES coffee_shops (id) ON DELETE CASCADE,
    topping_id BIGINT NOT NULL REFERENCES toppings (id) ON DELETE CASCADE,
    PRIMARY KEY (shop_id, topping_id)
);
CREATE INDEX idx_shop_stopped_toppings_topping_id ON shop_stopped_toppings (topping_id);

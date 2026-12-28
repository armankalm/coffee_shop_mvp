-- Bonus programme: every 7 paid coffees give one free. The balance is computed from order items,
-- so cancelling an order takes its coffees and returned rewards into account by itself.

-- Number behind the customer's QR code. One card works in every network of shops.
ALTER TABLE users ADD COLUMN loyalty_code VARCHAR(10);
UPDATE users SET loyalty_code =
    LPAD(((('x' || SUBSTR(MD5(gen_random_uuid()::text), 1, 15))::bit(60)::bigint) % 10000000000)::text, 10, '0');
ALTER TABLE users ALTER COLUMN loyalty_code SET NOT NULL;
ALTER TABLE users ADD CONSTRAINT uq_users_loyalty_code UNIQUE (loyalty_code);

-- Made by staff at the counter. With a scanned card such an order belongs to the customer.
ALTER TABLE orders ADD COLUMN at_counter BOOLEAN NOT NULL DEFAULT FALSE;

-- bonus_coffee: the item counts towards the card of the order's user (older orders do not).
ALTER TABLE order_items ADD COLUMN bonus_coffee  BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE order_items ADD COLUMN free_quantity INT     NOT NULL DEFAULT 0;
ALTER TABLE order_items ADD CONSTRAINT chk_order_items_free_quantity
    CHECK (free_quantity >= 0 AND free_quantity <= quantity);

-- Daily working hours in the business timezone (app.order.timezone). Both empty: open around the clock.
-- closes_at earlier than opens_at means the shop works past midnight.
ALTER TABLE coffee_shops ADD COLUMN opens_at  TIME;
ALTER TABLE coffee_shops ADD COLUMN closes_at TIME;
ALTER TABLE coffee_shops ADD CONSTRAINT chk_coffee_shops_hours
    CHECK ((opens_at IS NULL) = (closes_at IS NULL) AND opens_at <> closes_at);

-- Where the shop is, for "nearest to me". Empty until an admin fills it in.
ALTER TABLE coffee_shops ADD COLUMN latitude  DOUBLE PRECISION;
ALTER TABLE coffee_shops ADD COLUMN longitude DOUBLE PRECISION;
ALTER TABLE coffee_shops ADD CONSTRAINT chk_coffee_shops_location
    CHECK ((latitude IS NULL) = (longitude IS NULL)
           AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180);

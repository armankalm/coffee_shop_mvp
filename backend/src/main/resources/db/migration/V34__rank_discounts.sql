ALTER TABLE coffee_perks ADD COLUMN discount_percent integer CHECK (discount_percent BETWEEN 1 AND 10);
ALTER TABLE orders ADD COLUMN rank_percent integer CHECK (rank_percent BETWEEN 1 AND 10),
                   ADD COLUMN rank_savings numeric(10,2) CHECK (rank_savings > 0);
ALTER TABLE coffee_redemptions ALTER COLUMN staff_id DROP NOT NULL,
    ADD COLUMN order_id bigint UNIQUE REFERENCES orders,
    ADD CONSTRAINT redemption_source CHECK (order_id IS NOT NULL OR staff_id IS NOT NULL);

-- Both staff and customer cancellations release only the discount tied to this order.
CREATE FUNCTION release_rank_discount() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM ref_order_statuses WHERE id=NEW.status_id AND code='CANCELLED') THEN
        DELETE FROM coffee_redemptions WHERE order_id=NEW.id;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER rank_discount_cancel AFTER UPDATE OF status_id ON orders
FOR EACH ROW WHEN (OLD.status_id IS DISTINCT FROM NEW.status_id AND NEW.rank_percent IS NOT NULL)
EXECUTE FUNCTION release_rank_discount();

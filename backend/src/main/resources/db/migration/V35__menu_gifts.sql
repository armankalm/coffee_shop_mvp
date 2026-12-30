ALTER TABLE coffee_perks
  ADD COLUMN gift_kind varchar(16),
  ADD COLUMN gift_id bigint,
  ADD CONSTRAINT gift_target CHECK (
    (gift_kind IS NULL AND gift_id IS NULL) OR
    (gift_kind IS NOT NULL AND discount_percent IS NULL AND
      ((gift_kind='ANY_TOPPING' AND gift_id IS NULL) OR
       (gift_kind IN ('PRODUCT','TOPPING') AND gift_id IS NOT NULL))));
ALTER TABLE orders ADD COLUMN rank_gift varchar(255);
ALTER TABLE order_items ADD COLUMN rank_gift varchar(255),
  ADD COLUMN gifted_product boolean NOT NULL DEFAULT false;
DROP TRIGGER rank_discount_cancel ON orders;
CREATE TRIGGER rank_discount_cancel AFTER UPDATE OF status_id ON orders
FOR EACH ROW WHEN (OLD.status_id IS DISTINCT FROM NEW.status_id AND NEW.rank_savings IS NOT NULL)
EXECUTE FUNCTION release_rank_discount();

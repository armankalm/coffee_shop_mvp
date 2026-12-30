-- Older counter orders did not store the scan flag. Exclude staff-owned counter sales.
ALTER TABLE orders ADD COLUMN anonymous_counter boolean NOT NULL DEFAULT false;
UPDATE orders o SET anonymous_counter=true FROM users u JOIN ref_user_roles r ON u.role_id=r.id
WHERE o.at_counter AND o.user_id=u.id AND r.code<>'USER';

-- A separate code keeps the private loyalty card number out of invitations.
ALTER TABLE users ADD COLUMN invite_code uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE;
CREATE TABLE coffee_invites (
    guest_id bigint PRIMARY KEY REFERENCES users,
    inviter_id bigint NOT NULL REFERENCES users,
    CHECK (guest_id <> inviter_id)
);
CREATE TABLE coffee_reviews (
    order_id bigint PRIMARY KEY REFERENCES orders,
    stars int NOT NULL CHECK (stars BETWEEN 1 AND 5),
    feedback varchar(500) NOT NULL
);
CREATE TABLE coffee_points (
    id bigserial PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users,
    shop_id bigint REFERENCES coffee_shops,
    reason text NOT NULL,
    source_id bigint NOT NULL,
    points int NOT NULL CHECK (points > 0),
    earned_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(user_id, reason, source_id)
);
CREATE INDEX coffee_points_history ON coffee_points(user_id, earned_at, id);

CREATE FUNCTION credit_coffee_order(o orders, earned timestamptz) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    guest bigint := o.user_id;
    day_key date := (earned AT TIME ZONE 'Asia/Almaty')::date;
BEGIN
    IF o.anonymous_counter THEN RETURN; END IF;
    -- Serialize first-order and streak checks with invite registration.
    PERFORM 1 FROM users WHERE id = guest FOR UPDATE;
    INSERT INTO coffee_points(user_id, shop_id, reason, source_id, points, earned_at)
    VALUES (guest,o.shop_id,'ORDER',o.id,20,earned),
           (guest,o.shop_id,'FIRST',0,50,earned),
           (guest,o.shop_id,'SHOP',o.shop_id,30,earned)
    ON CONFLICT DO NOTHING;

    INSERT INTO coffee_points(user_id,shop_id,reason,source_id,points,earned_at)
    SELECT DISTINCT guest,o.shop_id,'DRINK',p.id,10,earned
    FROM order_items i JOIN products p ON p.id=i.product_id
    JOIN ref_product_categories c ON c.id=p.category_id
    WHERE i.order_id=o.id AND c.code IN ('COFFEE','TEA','COLD_DRINKS')
    ON CONFLICT DO NOTHING;

    -- One bonus for each non-overlapping run of three calendar days.
    IF (SELECT count(DISTINCT (earned_at AT TIME ZONE 'Asia/Almaty')::date)
        FROM coffee_points WHERE user_id=guest AND reason='ORDER'
        AND earned_at >= ((day_key-2)::timestamp AT TIME ZONE 'Asia/Almaty')
        AND earned_at < ((day_key+1)::timestamp AT TIME ZONE 'Asia/Almaty')) = 3
       AND NOT EXISTS (SELECT 1 FROM coffee_points WHERE user_id=guest AND reason='STREAK'
                       AND (earned_at AT TIME ZONE 'Asia/Almaty')::date >= day_key-2) THEN
        INSERT INTO coffee_points(user_id,shop_id,reason,source_id,points,earned_at)
        VALUES (guest,o.shop_id,'STREAK',day_key-date '2000-01-01',50,earned);
    END IF;
    INSERT INTO coffee_points(user_id,shop_id,reason,source_id,points,earned_at)
    SELECT inviter_id,o.shop_id,'INVITE',guest,100,earned FROM coffee_invites WHERE guest_id=guest
    ON CONFLICT DO NOTHING;
END $$;

DO $$
DECLARE past orders;
BEGIN
    FOR past IN SELECT o.* FROM orders o JOIN ref_order_statuses s ON s.id=o.status_id
                WHERE s.code='COMPLETED' ORDER BY o.created_at,o.id LOOP
        PERFORM credit_coffee_order(past,past.created_at);
    END LOOP;
END $$;

CREATE FUNCTION on_coffee_completion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM ref_order_statuses WHERE id=NEW.status_id AND code='COMPLETED') THEN
        PERFORM credit_coffee_order(NEW,clock_timestamp());
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER coffee_completion AFTER UPDATE OF status_id ON orders
FOR EACH ROW WHEN (OLD.status_id IS DISTINCT FROM NEW.status_id) EXECUTE FUNCTION on_coffee_completion();

INSERT INTO coffee_points(user_id,reason,source_id,points)
SELECT id,'PROFILE',0,20 FROM users WHERE trim(name)<>'' AND trim(phone)<>'';
CREATE FUNCTION on_coffee_profile() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO coffee_points(user_id,reason,source_id,points)
    VALUES(NEW.id,'PROFILE',0,20) ON CONFLICT DO NOTHING;
    RETURN NEW;
END $$;
CREATE TRIGGER coffee_profile AFTER INSERT OR UPDATE OF name,phone ON users
FOR EACH ROW WHEN (trim(NEW.name)<>'' AND trim(NEW.phone)<>'') EXECUTE FUNCTION on_coffee_profile();

CREATE TABLE coffee_program (
    shop_id bigint PRIMARY KEY REFERENCES coffee_shops,
    enabled boolean NOT NULL,
    include_past boolean NOT NULL,
    idle_days int NOT NULL CHECK (idle_days BETWEEN 0 AND 3650),
    drop_steps int NOT NULL CHECK (drop_steps BETWEEN 1 AND 6),
    started_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE coffee_perks (
    shop_id bigint REFERENCES coffee_program,
    tier int CHECK (tier BETWEEN 2 AND 7),
    title varchar(160) NOT NULL,
    monthly boolean NOT NULL,
    started_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(shop_id,tier)
);
CREATE TABLE coffee_redemptions (
    shop_id bigint REFERENCES coffee_program,
    user_id bigint REFERENCES users,
    tier int NOT NULL,
    period varchar(7) NOT NULL,
    title varchar(160) NOT NULL,
    staff_id bigint NOT NULL REFERENCES users,
    redeemed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(shop_id,user_id,tier,period)
);

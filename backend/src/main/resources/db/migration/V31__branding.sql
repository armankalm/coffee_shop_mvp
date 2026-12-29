ALTER TABLE companies ADD COLUMN branding_enabled boolean NOT NULL DEFAULT true,
                      ADD COLUMN branding jsonb;
ALTER TABLE coffee_shops ADD COLUMN brand_content jsonb;

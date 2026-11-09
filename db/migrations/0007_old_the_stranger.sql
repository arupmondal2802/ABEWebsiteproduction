ALTER TABLE "services" ADD COLUMN "is_addon" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Backfill: the Car Care services that mirror the cart's "Boost Your Service" add-ons
-- (lib/addonProducts.js). Same ids in every environment; untick "Add-on" in the admin panel to undo.
UPDATE "services" SET "is_addon" = true WHERE "id" IN (
	'service_1754739194000', -- Trim Restoration
	'service_1754739194001', -- Head Light Restoration
	'service_1754739194003', -- Chrome Polish
	'service_1754739194004', -- Bug And Tar Remover
	'service_1754739194005', -- Odor Blaster
	'service_1754739194006'  -- Ac Cleaning +Neturalizer
);

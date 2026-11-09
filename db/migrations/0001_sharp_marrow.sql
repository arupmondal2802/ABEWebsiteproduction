ALTER TABLE "coupons" DROP CONSTRAINT "coupons_type_check";--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_type_check" CHECK ("coupons"."type" IN ('percentage', 'fixed'));
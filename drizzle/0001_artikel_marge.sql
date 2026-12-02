ALTER TABLE "categories" ALTER COLUMN "default_margin_percent" SET DATA TYPE numeric(8, 2);--> statement-breakpoint
ALTER TABLE "articles" ADD COLUMN "margin_percent" numeric(8, 2);
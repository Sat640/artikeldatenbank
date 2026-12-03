CREATE TABLE "label_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"width_mm" numeric(6, 1) NOT NULL,
	"height_mm" numeric(6, 1) NOT NULL,
	"base_format_id" text DEFAULT 'klebe' NOT NULL,
	"content" text NOT NULL,
	"layout" text NOT NULL,
	"created_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "label_templates" ADD CONSTRAINT "label_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
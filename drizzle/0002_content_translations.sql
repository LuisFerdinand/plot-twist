-- Multi-language content library. Existing English text is copied into
-- translations.en before the old column is dropped, so no prompt is lost.
ALTER TABLE "content_library" ADD COLUMN "translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "content_library" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
UPDATE "content_library" SET "translations" = jsonb_build_object('en', "text") WHERE "text" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "content_library" DROP COLUMN "text";--> statement-breakpoint
ALTER TABLE "secret_missions" ADD COLUMN "translations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "secret_missions" ADD COLUMN "source" text DEFAULT 'system' NOT NULL;--> statement-breakpoint
ALTER TABLE "secret_missions" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
UPDATE "secret_missions" SET "translations" = jsonb_build_object('en', "text") WHERE "text" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "secret_missions" DROP COLUMN "text";

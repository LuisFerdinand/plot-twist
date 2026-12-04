ALTER TABLE "room_members" ADD COLUMN "is_bot" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "role" text DEFAULT 'user' NOT NULL;--> statement-breakpoint
CREATE INDEX "outbox_room_created_idx" ON "game_event_outbox" USING btree ("room_id","created_at");
CREATE TABLE "structure_events" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"warehouse_id" text NOT NULL,
	"corridor_number" integer NOT NULL,
	"level_count" integer NOT NULL,
	"position_count" integer NOT NULL,
	"first_code" text NOT NULL,
	"last_code" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "structure_events_corridor_positive" CHECK ("structure_events"."corridor_number" > 0)
);
--> statement-breakpoint
ALTER TABLE "structure_events" ADD CONSTRAINT "structure_events_warehouse_id_warehouses_id_fk" FOREIGN KEY ("warehouse_id") REFERENCES "public"."warehouses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "structure_events" ADD CONSTRAINT "structure_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "structure_events_created_idx" ON "structure_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "structure_events_user_idx" ON "structure_events" USING btree ("user_id");--> statement-breakpoint
-- Fecha a API pública do Supabase: sem RLS, a tabela nasce legível pela internet.
ALTER TABLE "structure_events" ENABLE ROW LEVEL SECURITY;

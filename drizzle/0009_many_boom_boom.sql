CREATE TABLE "user_notices" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"type" text NOT NULL,
	"detail" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_notices" ADD CONSTRAINT "user_notices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "user_notices_pendentes_idx" ON "user_notices" USING btree ("user_id","read_at");--> statement-breakpoint
-- Fecha a API pública do Supabase: sem RLS, a tabela nasce legível pela internet.
ALTER TABLE "user_notices" ENABLE ROW LEVEL SECURITY;

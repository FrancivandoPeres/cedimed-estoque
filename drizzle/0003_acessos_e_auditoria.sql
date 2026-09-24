CREATE TABLE "access_audit_log" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_id" text NOT NULL,
	"target_user_id" text NOT NULL,
	"action" text NOT NULL,
	"permission" text,
	"previous_value" text,
	"new_value" text,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_permissions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"permission" text NOT NULL,
	"granted" boolean NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_login_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "access_audit_log" ADD CONSTRAINT "access_audit_log_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "access_audit_log" ADD CONSTRAINT "access_audit_log_target_user_id_users_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_permissions" ADD CONSTRAINT "user_permissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "access_audit_target_idx" ON "access_audit_log" USING btree ("target_user_id","created_at");--> statement-breakpoint
CREATE INDEX "access_audit_created_idx" ON "access_audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "access_audit_actor_idx" ON "access_audit_log" USING btree ("actor_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_permissions_user_permission_uq" ON "user_permissions" USING btree ("user_id","permission");--> statement-breakpoint
CREATE INDEX "user_permissions_user_idx" ON "user_permissions" USING btree ("user_id");--> statement-breakpoint

-- Tabela nova nasce aberta para a API pública do Supabase (ver 0002). Estas
-- duas guardam justamente quem pode o quê e o histórico de quem mexeu nisso:
-- ficam fechadas, como todas as outras. Sem política escrita, a regra é negar.
ALTER TABLE "user_permissions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "access_audit_log" ENABLE ROW LEVEL SECURITY;

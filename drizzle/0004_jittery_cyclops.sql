CREATE TABLE "suppliers" (
	"id" text PRIMARY KEY NOT NULL,
	"cnpj" text NOT NULL,
	"name" text NOT NULL,
	"search_name" text,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "suppliers_cnpj_unique" UNIQUE("cnpj")
);
--> statement-breakpoint
ALTER TABLE "batches" ADD COLUMN "supplier_id" text;--> statement-breakpoint
CREATE INDEX "suppliers_name_idx" ON "suppliers" USING btree ("name");--> statement-breakpoint
CREATE INDEX "suppliers_search_name_idx" ON "suppliers" USING btree ("search_name");--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "batches_supplier_idx" ON "batches" USING btree ("supplier_id");--> statement-breakpoint

-- Fecha a tabela nova para a API pública do Supabase, como a 0002 fez com as
-- demais. A 0002 já revoga os privilégios padrão das tabelas futuras, mas a
-- proteção por linha é por tabela e não se herda: sem esta linha, `suppliers`
-- nasceria sem ela. Sem nenhuma política escrita, a regra é negar — e o CEDIMED
-- fala com o banco pelo papel `postgres`, que a ignora.
ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;

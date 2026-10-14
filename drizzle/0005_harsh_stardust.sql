CREATE TABLE "invoices" (
	"id" text PRIMARY KEY NOT NULL,
	"supplier_id" text NOT NULL,
	"number" text NOT NULL,
	"series" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "batches" ADD COLUMN "invoice_id" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_supplier_number_series_uq" ON "invoices" USING btree ("supplier_id","number","series");--> statement-breakpoint
CREATE INDEX "invoices_supplier_idx" ON "invoices" USING btree ("supplier_id");--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "batches_invoice_idx" ON "batches" USING btree ("invoice_id");--> statement-breakpoint

-- Fecha a tabela nova para a API pública do Supabase, como a 0002 fez com as
-- demais e a 0004 com `suppliers`. A proteção por linha é por tabela e não se
-- herda; sem nenhuma política escrita, a regra é negar.
ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;

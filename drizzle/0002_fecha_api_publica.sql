-- Fecha o banco para a API pública do Supabase.
--
-- O Supabase publica uma API REST na internet e entrega, junto com ela, uma
-- chave "anon" que vai no navegador de qualquer visitante. Por padrão os papéis
-- `anon` e `authenticated` recebem SELECT, INSERT, UPDATE, DELETE e TRUNCATE em
-- tudo que é criado no schema `public`. Sem proteção por linha, isso significa
-- que qualquer pessoa na internet poderia ler as senhas, virar dona do sistema
-- ou apagar o estoque inteiro, sem passar pela tela de login.
--
-- O CEDIMED não usa essa API: ele fala com o banco direto, pelo papel
-- `postgres`, que ignora a proteção por linha. Então fechar tudo aqui não muda
-- nada para o sistema e tira a porta dos fundos.
--
-- Se um dia alguém quiser usar a API REST do Supabase, o caminho é devolver as
-- permissões E escrever políticas de acesso — nunca só devolver as permissões.

-- 1. Liga a proteção por linha. Sem nenhuma política escrita, a regra é negar.
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "warehouses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "corridors" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "levels" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "positions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "medications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "batches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stock_movements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "release_requests" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "login_attempts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint

-- 2. Tira as permissões dos papéis públicos e faz as tabelas futuras já
--    nascerem fechadas. Os papéis `anon` e `authenticated` só existem no
--    Supabase: nos testes o Postgres é comum, então cada um é tratado apenas
--    se existir.
DO $$
DECLARE
  papel text;
BEGIN
  FOREACH papel IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = papel) THEN
      EXECUTE format('REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM %I', papel);
      EXECUTE format('REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM %I', papel);
      EXECUTE format('REVOKE ALL PRIVILEGES ON ALL FUNCTIONS IN SCHEMA public FROM %I', papel);
      EXECUTE format('REVOKE USAGE ON SCHEMA public FROM %I', papel);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM %I', papel);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %I', papel);
      EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %I', papel);
    END IF;
  END LOOP;
END $$;

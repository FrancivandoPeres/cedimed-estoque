import { cookies } from "next/headers";
import { SearchForm } from "@/components/inventory/search-form";
import { AppNav } from "@/components/shell/app-nav";
import { Brand } from "@/components/shell/brand";
import { NAV_ITEMS } from "@/components/shell/navigation";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { UpdateNotice } from "@/components/shell/update-notice";
import { logout } from "@/modules/auth/actions";
import { requireUser } from "@/modules/auth/dal";
import { can, ROLE_SHORT_LABELS } from "@/modules/auth/permissions";
import { getHeldStockTotals } from "@/modules/inventory/held-queries";
import { countPendingReleaseRequests } from "@/modules/inventory/release-queries";
import { currentVersion } from "@/lib/version";
import { DEFAULT_THEME, isTheme, THEME_COOKIE } from "@/modules/theme/theme";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const escolhido = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(escolhido) ? escolhido : DEFAULT_THEME;
  const items = NAV_ITEMS.filter((item) => can(user, item.permission));
  // Aviso no menu: pedidos de liberação esperando quem pode aprovar.
  const [pendingReleases, heldTotals] = await Promise.all([
    can(user, "status:approve") ? countPendingReleaseRequests() : 0,
    getHeldStockTotals(),
  ]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-signal focus:px-3 focus:py-2 focus:text-on-signal"
      >
        Pular para o conteúdo
      </a>

      <aside className="bg-rail text-rail-ink lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <div className="flex items-center justify-between gap-4 px-4 py-3 lg:px-5 lg:py-6">
          <Brand />
        </div>
        <div className="hidden px-4 pb-3 lg:block lg:px-3">
          <SearchForm action="/pesquisa" tone="dark" placeholder="Pesquisar medicamento" />
        </div>
        <div className="px-2 pb-2 lg:flex-1 lg:px-3">
          <AppNav
            items={items}
            badges={{ "/liberacoes": pendingReleases, "/lotes-retidos": heldTotals.count }}
          />
        </div>
        <div className="hidden border-t border-rail-ink/10 px-5 py-4 lg:block">
          <ThemeToggle current={theme} />
          <p className="mt-4 truncate text-sm font-semibold">{user.name}</p>
          <p className="text-xs text-rail-ink/60">{ROLE_SHORT_LABELS[user.role]}</p>
          <form action={logout} className="mt-3">
            <button
              type="submit"
              className="text-sm text-rail-ink/75 underline-offset-4 hover:text-rail-ink hover:underline"
            >
              Sair
            </button>
          </form>
        </div>
      </aside>

      <main id="conteudo" className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        {children}
        <div className="mt-10 border-t border-line pt-4 lg:hidden">
          <ThemeToggle current={theme} tone="page" />
          <form action={logout} className="mt-4">
            <p className="text-sm text-steel">
              {user.name}, {ROLE_SHORT_LABELS[user.role].toLowerCase()}
            </p>
            <button type="submit" className="mt-1 text-sm font-semibold text-ink underline">
              Sair
            </button>
          </form>
        </div>
      </main>

      {/* Versão que esta aba carregou; o aviso compara com a publicada. */}
      <UpdateNotice carregada={currentVersion()} />
    </div>
  );
}

import { cookies } from "next/headers";
import { SearchForm } from "@/components/inventory/search-form";
import { AppNav } from "@/components/shell/app-nav";
import { Brand } from "@/components/shell/brand";
import { MobileMenu } from "@/components/shell/mobile-menu";
import { FOOTER_BUTTON } from "@/components/shell/footer-button";
import { NAV_ITEMS } from "@/components/shell/navigation";
import { ProfileButton } from "@/components/shell/profile-button";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { UpdateNotice } from "@/components/shell/update-notice";
import { logout } from "@/modules/auth/actions";
import { requireUser } from "@/modules/auth/dal";
import { treatmentName } from "@/modules/auth/display-name";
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
        <MobileMenu brand={<Brand />}>
          <div className="hidden pb-3 lg:block">
            <SearchForm action="/pesquisa" tone="dark" placeholder="Pesquisar medicamento" />
          </div>
          <AppNav
            items={items}
            badges={{ "/liberacoes": pendingReleases, "/lotes-retidos": heldTotals.count }}
          />
        </MobileMenu>
        <div className="hidden border-t border-rail-ink/10 px-5 py-4 lg:block">
          <p className="truncate text-sm font-semibold">{treatmentName(user)}</p>
          <p className="truncate text-xs text-rail-ink/60">{user.email}</p>
          <p className="mt-0.5 text-[0.6875rem] font-bold uppercase tracking-wide text-rail-ink/50">
            {ROLE_SHORT_LABELS[user.role]}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <ProfileButton
              name={treatmentName(user)}
              accountName={user.name}
              email={user.email}
              podeExportar={can(user, "reports:export")}
            />
            <form action={logout}>
              <button type="submit" className={FOOTER_BUTTON.rail}>
                Sair
              </button>
            </form>
            <ThemeToggle current={theme} compact />
          </div>
        </div>
      </aside>

      <main id="conteudo" className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
        {children}
        <div className="mt-10 border-t border-line pt-4 lg:hidden">
          <p className="truncate text-sm font-semibold text-ink">{treatmentName(user)}</p>
          <p className="truncate text-xs text-steel">{user.email}</p>
          <p className="mt-0.5 text-[0.6875rem] font-bold uppercase tracking-wide text-steel">
            {ROLE_SHORT_LABELS[user.role]}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <ProfileButton
              tone="page"
              name={treatmentName(user)}
              accountName={user.name}
              email={user.email}
              podeExportar={can(user, "reports:export")}
            />
            <form action={logout}>
              <button type="submit" className={FOOTER_BUTTON.page}>
                Sair
              </button>
            </form>
            <ThemeToggle current={theme} tone="page" compact />
          </div>
        </div>
      </main>

      {/* Versão que esta aba carregou; o aviso compara com a publicada. */}
      <UpdateNotice carregada={currentVersion()} />
    </div>
  );
}

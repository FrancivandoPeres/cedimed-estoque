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
    /*
      No computador a coluna reservada é a faixa estreita, de 4rem. O menu
      aberto flutua por cima dela — se empurrasse o conteúdo, o mapa do galpão
      se redesenharia a cada passagem do mouse, e o olho perderia o lugar.
    */
    <div className="min-h-dvh lg:grid lg:grid-cols-[4rem_minmax(0,1fr)]">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-signal focus:px-3 focus:py-2 focus:text-on-signal"
      >
        Pular para o conteúdo
      </a>

      {/*
        `group` para os filhos saberem que o menu está aberto. Fica recolhido
        em 4rem e cresce ao passar o mouse; `focus-within` abre também para
        quem anda de teclado, senão a tecla Tab entraria num menu invisível.

        O conteúdo de dentro mantém 17rem sempre, e é o `overflow-hidden` que
        corta. Assim nada se reposiciona ao abrir: a faixa só revela o que já
        estava lá, e os ícones não dançam.
      */}
      <aside className="group bg-rail text-rail-ink lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-16 lg:overflow-hidden lg:transition-[width] lg:duration-200 lg:hover:w-[17rem] lg:focus-within:w-[17rem] motion-reduce:lg:transition-none">
        <div className="lg:flex lg:h-dvh lg:w-[17rem] lg:flex-col">
          <MobileMenu brand={<Brand recolhivel />}>
            {/* Invisível, e não só transparente: campo que não se vê não se clica. */}
            <div className="hidden pb-3 lg:block lg:invisible lg:group-hover:visible lg:group-focus-within:visible">
              <SearchForm action="/pesquisa" tone="dark" placeholder="Pesquisar medicamento" />
            </div>
            <AppNav
              items={items}
              badges={{ "/liberacoes": pendingReleases, "/lotes-retidos": heldTotals.count }}
            />
          </MobileMenu>
          <div className="hidden border-t border-rail-ink/10 px-5 py-4 lg:block lg:invisible lg:group-hover:visible lg:group-focus-within:visible">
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
        </div>
      </aside>

      {/*
        O menu saiu do fluxo ao virar fixo, então a primeira coluna ficaria
        vazia e o conteúdo escorregaria para debaixo dele. `col-start-2` prende
        o conteúdo na segunda coluna.
      */}
      <main id="conteudo" className="min-w-0 px-4 py-6 sm:px-6 lg:col-start-2 lg:px-10 lg:py-10">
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

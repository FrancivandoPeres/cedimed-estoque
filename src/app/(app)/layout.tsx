import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { SearchForm } from "@/components/inventory/search-form";
import { AppNav } from "@/components/shell/app-nav";
import { BarraInferior } from "@/components/shell/barra-inferior";
import { AvisoAoUsuario } from "@/components/shell/aviso-ao-usuario";
import { AvisoSalvo } from "@/components/shell/aviso-salvo";
import { Brand } from "@/components/shell/brand";
import { MobileMenu } from "@/components/shell/mobile-menu";
import { FOOTER_BUTTON } from "@/components/shell/footer-button";
import { HREFS_DA_BARRA, NAV_ITEMS } from "@/components/shell/navigation";
import { ProfileButton } from "@/components/shell/profile-button";
import { SideRail } from "@/components/shell/side-rail";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { UpdateNotice } from "@/components/shell/update-notice";
import { db } from "@/db/client";
import { avisoPendente } from "@/modules/access/moderate-display-name";
import { logout } from "@/modules/auth/actions";
import { type CurrentUser, requireUser } from "@/modules/auth/dal";
import { treatmentName } from "@/modules/auth/display-name";
import { can, ROLE_SHORT_LABELS } from "@/modules/auth/permissions";
import { getHeldStockTotals } from "@/modules/inventory/held-queries";
import { countPendingReleaseRequests } from "@/modules/inventory/release-queries";
import { contarPedidosAbertos } from "@/modules/orders/queries";
import { currentVersion } from "@/lib/version";
import { DEFAULT_THEME, isTheme, type Theme, THEME_COOKIE } from "@/modules/theme/theme";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const escolhido = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(escolhido) ? escolhido : DEFAULT_THEME;
  const items = NAV_ITEMS.filter((item) => can(user, item.permission));
  // A barra do celular só mostra o que a pessoa pode abrir — a mesma lista do menu.
  const itensDaBarra = HREFS_DA_BARRA.flatMap((href) => items.filter((item) => item.href === href));
  // Aviso no menu: pedidos de liberação esperando quem pode aprovar.
  const [pendingReleases, heldTotals, aviso, pedidosAbertos] = await Promise.all([
    can(user, "status:approve") ? countPendingReleaseRequests() : 0,
    getHeldStockTotals(),
    // Recado do sistema para esta pessoa, se houver um esperando.
    avisoPendente(db, user.id),
    // Pedidos esperando separação: o número fica no menu, como os retidos.
    contarPedidosAbertos(),
  ]);
  // Os mesmos números no menu e na barra do celular.
  const badges = {
    "/liberacoes": pendingReleases,
    "/lotes-retidos": heldTotals.count,
    "/pedidos": pedidosAbertos,
  };

  return (
    /*
      No computador a coluna reservada é a faixa estreita, de 4rem. O menu
      aberto flutua por cima dela — se empurrasse o conteúdo, o mapa do galpão
      se redesenharia a cada passagem do mouse, e o olho perderia o lugar.
    */
    <div className="min-h-dvh lg:grid lg:grid-cols-[4rem_minmax(0,1fr)]">
      {/*
        Fica no degrau mais alto (o `aviso` de components/ui/camadas): é a
        porta de entrada de quem usa teclado, e não pode aparecer atrás do
        menu nem de um aviso. Escrito aqui à mão porque só vale com foco, e a
        escada guarda a classe simples.
      */}
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-signal focus:px-3 focus:py-2 focus:text-on-signal"
      >
        Pular para o conteúdo
      </a>

      <SideRail>
        <MobileMenu
          brand={
            /* A marca leva à tela inicial, como em qualquer site: é o "voltar ao começo". */
            <Link
              href="/"
              aria-label="CEDIMED Estoque — tela inicial"
              className="block rounded-[var(--radius-slot)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current"
            >
              <Brand recolhivel />
            </Link>
          }
          quemEstaLogado={treatmentName(user)}
        >
          {/* Invisível, e não só transparente: campo que não se vê não se clica. */}
          <div className="hidden pb-3 lg:block lg:invisible lg:group-data-[aberto=sim]:visible">
            <SearchForm action="/pesquisa" tone="dark" placeholder="Pesquisar medicamento" />
          </div>
          <AppNav items={items} badges={badges} />
          {/*
            No celular quem está logado fecha a lista do menu, e não o fim da
            página: o Sair e o Meu perfil ficavam depois de todo o conteúdo, e
            numa tela comprida era preciso rolar até o fim para achá-los.
          */}
          <div className="mt-2 border-t border-rail-ink/10 px-3 pb-2 pt-4 lg:hidden">
            <QuemEstaLogado user={user} theme={theme} />
          </div>
        </MobileMenu>
        <div className="hidden border-t border-rail-ink/10 px-5 py-4 lg:block lg:invisible lg:group-data-[aberto=sim]:visible">
          <QuemEstaLogado user={user} theme={theme} />
        </div>
      </SideRail>

      {/*
        O menu saiu do fluxo ao virar fixo, então a primeira coluna ficaria
        vazia e o conteúdo escorregaria para debaixo dele. `col-start-2` prende
        o conteúdo na segunda coluna.
      */}
      {/*
        O pé do conteúdo reserva a altura da barra de baixo do celular: sem
        isso, o último cartão de cada tela ficaria escondido atrás dela.
      */}
      <main
        id="conteudo"
        className="min-w-0 px-4 pb-[calc(var(--altura-barra-inferior)+1.5rem)] pt-6 sm:px-6 lg:col-start-2 lg:px-10 lg:py-10"
      >
        {children}
      </main>

      {/* Versão que esta aba carregou; o aviso compara com a publicada. */}
      <UpdateNotice carregada={currentVersion()} />

      {/*
        A faixa de "salvo" das ações cuja janela fecha sozinha. Lê o endereço
        (a chegada do cadastro de entrada), e quem lê o endereço precisa de
        Suspense em volta.
      */}
      <Suspense fallback={null}>
        <AvisoSalvo />
      </Suspense>

      {/* Celular: as telas do dia a dia ao alcance do polegar. */}
      <BarraInferior items={itensDaBarra} badges={badges} />

      {/*
        Recado esperando: sobe em qualquer tela que a pessoa abra, e some
        quando ela dá por lido. Fica aqui, no layout, porque o recado é para
        a pessoa — não para a tela em que ela por acaso entrou.
      */}
      {aviso && (
        <AvisoAoUsuario
          id={aviso.id}
          tipo={aviso.type}
          detalhe={aviso.detail}
          nomeDoCadastro={user.name}
        />
      )}
    </div>
  );
}

/**
 * Quem está logado e os botões dele — Meu perfil, Sair e o tema. Mora no
 * rodapé do menu, no computador e no celular; um componente só, para os dois
 * lugares não saírem do passo no primeiro ajuste.
 */
function QuemEstaLogado({ user, theme }: { user: CurrentUser; theme: Theme }) {
  return (
    <>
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
    </>
  );
}

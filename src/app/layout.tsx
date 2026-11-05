import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import { cookies } from "next/headers";
import { SemInternet } from "@/components/shell/sem-internet";
import { DEFAULT_THEME, isTheme, THEME_BAR_COLOR, THEME_COOKIE } from "@/modules/theme/theme";
import "./globals.css";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "CEDIMED Estoque", template: "%s | CEDIMED Estoque" },
  description: "Mapa e controle do estoque de medicamentos da CEDIMED.",
  /*
    iPhone: "Adicionar à Tela de Início" abre em tela cheia, como app, com o
    nome curto embaixo do ícone. O ícone é o app/apple-icon.png; o resto do
    app instalado vem de app/manifest.ts.
  */
  appleWebApp: { capable: true, title: "CEDIMED", statusBarStyle: "black" },
};

/**
 * A faixa do relógio e da bateria pinta com a cor do menu, no tema da pessoa
 * — lida do mesmo cookie que pinta a página.
 *
 * `viewportFit: "cover"` deixa a página ir até a borda do aparelho, e é o que
 * faz o `env(safe-area-inset-*)` valer: sem ele o iPhone diz que a faixa do
 * gesto mede zero, e a barra de baixo ficaria sob o traço do gesto.
 */
export async function generateViewport(): Promise<Viewport> {
  const escolhido = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(escolhido) ? escolhido : DEFAULT_THEME;
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: THEME_BAR_COLOR[theme],
  };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // O tema vem do cookie antes do primeiro pixel: a página nasce na cor certa.
  const escolhido = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(escolhido) ? escolhido : DEFAULT_THEME;

  return (
    <html lang="pt-BR" data-theme={theme} className={`${archivo.variable} h-full antialiased`}>
      <body className="min-h-full">
        {children}
        {/* No layout raiz: vale para o sistema inteiro, inclusive o login. */}
        <SemInternet />
      </body>
    </html>
  );
}

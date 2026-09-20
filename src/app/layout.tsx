import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { cookies } from "next/headers";
import { DEFAULT_THEME, isTheme, THEME_COOKIE } from "@/modules/theme/theme";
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
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // O tema vem do cookie antes do primeiro pixel: a página nasce na cor certa.
  const escolhido = (await cookies()).get(THEME_COOKIE)?.value;
  const theme = isTheme(escolhido) ? escolhido : DEFAULT_THEME;

  return (
    <html lang="pt-BR" data-theme={theme} className={`${archivo.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}

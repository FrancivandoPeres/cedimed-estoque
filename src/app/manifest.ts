import type { MetadataRoute } from "next";
import { THEME_BAR_COLOR } from "@/modules/theme/theme";

/**
 * O que faz o celular tratar o sistema como app: "Instalar app" no Android,
 * "Adicionar à Tela de Início" no iPhone. Instalado, ele abre em tela cheia,
 * sem a barra de endereço do navegador, com o ícone do CEDIMED.
 *
 * Servido em /manifest.webmanifest, que fica fora do login no proxy
 * (src/proxy.ts): o celular lê este arquivo antes de alguém entrar, e não há
 * dado nenhum aqui.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CEDIMED Estoque",
    short_name: "CEDIMED",
    description: "Mapa e controle do estoque de medicamentos da CEDIMED.",
    lang: "pt-BR",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // A tela que aparece enquanto o app abre: a cor do menu, que é a primeira
    // coisa que se vê lá dentro — sem clarão branco antes.
    background_color: THEME_BAR_COLOR.claro,
    theme_color: THEME_BAR_COLOR.claro,
    categories: ["business", "productivity", "medical"],
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icones/icone-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    /*
      Segurar o dedo no ícone (Android) mostra estes atalhos. São as mesmas
      telas da barra de baixo — quem abre o app para procurar um remédio vai
      direto para a busca.
    */
    shortcuts: [
      { name: "Pesquisar", url: "/pesquisa", icons: [{ src: "/icones/icone-192.png", sizes: "192x192" }] },
      { name: "Mapa do estoque", short_name: "Mapa", url: "/mapa", icons: [{ src: "/icones/icone-192.png", sizes: "192x192" }] },
      { name: "Lotes retidos", short_name: "Retidos", url: "/lotes-retidos", icons: [{ src: "/icones/icone-192.png", sizes: "192x192" }] },
    ],
  };
}

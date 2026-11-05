"use client";

import { useEffect, useRef, useState } from "react";
import { CAMADA } from "@/components/ui/camadas";
import { cn } from "@/lib/cn";

/** Quanto tempo o "a internet voltou" fica na tela. */
const AVISO_DE_VOLTA_MS = 4000;

/**
 * Avisa quando o celular perde a internet — e não deixa ninguém achar que
 * salvou alguma coisa nesse meio-tempo.
 *
 * O galpão tem cantos sem sinal. Sem este aviso, quem confirmava uma saída
 * ali via o botão girar e depois uma tela de erro, ou nada; e a pergunta "a
 * saída entrou ou não?" ficava sem resposta, num estoque de medicamento.
 *
 * Três coisas, enquanto não há internet:
 *
 * 1. A faixa no topo diz o que está acontecendo, antes de a pessoa tentar.
 * 2. Todo envio de formulário é barrado antes de sair (escuta na fase de
 *    captura, na janela, antes do React): nada sai pela metade. Quem tenta
 *    vê "Não foi salvo" e o celular vibra.
 * 3. Os links também são barrados. Sem isso, tocar num link levaria à página
 *    de "sem conexão" do navegador, e o que estava na tela se perderia.
 *
 * `navigator.onLine` só sabe se o aparelho tem rede, não se o servidor
 * responde — sinal fraco passa por "online". Para esses casos, a tela de
 * erro (app/(app)/error.tsx) diz para conferir antes de repetir.
 */
export function SemInternet() {
  // Começa "online" no servidor e no primeiro desenho; o real vem no efeito,
  // senão o HTML do servidor e o do navegador discordariam.
  const [online, setOnline] = useState(true);
  const [voltou, setVoltou] = useState(false);
  // Cada tentativa barrada soma um: a chave nova refaz o aviso, e o leitor de
  // tela o anuncia de novo.
  const [barradas, setBarradas] = useState(0);

  useEffect(() => {
    let relogio: ReturnType<typeof setTimeout> | undefined;

    function atualizar() {
      const agora = navigator.onLine;
      setOnline(agora);
      // O CSS lê esta marca para apagar os botões de enviar (globals.css).
      document.documentElement.toggleAttribute("data-sem-internet", !agora);
      if (agora) {
        setBarradas(0);
      }
    }

    function voltar() {
      atualizar();
      setVoltou(true);
      clearTimeout(relogio);
      relogio = setTimeout(() => setVoltou(false), AVISO_DE_VOLTA_MS);
    }

    function cair() {
      clearTimeout(relogio);
      setVoltou(false);
      atualizar();
    }

    function barrar(evento: Event) {
      evento.preventDefault();
      evento.stopPropagation();
      setBarradas((n) => n + 1);
      navigator.vibrate?.(200);
    }

    function aoEnviar(evento: SubmitEvent) {
      if (!navigator.onLine) barrar(evento);
    }

    function aoTocar(evento: MouseEvent) {
      if (navigator.onLine) return;
      const link = (evento.target as Element | null)?.closest?.("a[href]");
      if (!link) return;
      // Âncora na mesma página (ex.: "Pular para o conteúdo") não precisa de rede.
      if (link.getAttribute("href")?.startsWith("#")) return;
      barrar(evento);
    }

    atualizar();
    window.addEventListener("online", voltar);
    window.addEventListener("offline", cair);
    window.addEventListener("submit", aoEnviar, true);
    window.addEventListener("click", aoTocar, true);
    return () => {
      clearTimeout(relogio);
      window.removeEventListener("online", voltar);
      window.removeEventListener("offline", cair);
      window.removeEventListener("submit", aoEnviar, true);
      window.removeEventListener("click", aoTocar, true);
      document.documentElement.removeAttribute("data-sem-internet");
    };
  }, []);

  /*
    A faixa precisa ficar por cima das janelas — é com a janela de dar saída
    aberta que o "Não foi salvo" mais importa. Só que janela aberta pelo
    navegador mora numa camada acima de qualquer `z-index` da página, e a
    faixa ficaria escondida atrás dela.

    Como popover ela entra nessa mesma camada; e reaberta a cada mudança, vai
    para o topo dela, acima de qualquer janela aberta antes. Navegador sem
    popover (iOS anterior ao 17) ignora o atributo e mostra a faixa como antes,
    pelo `fixed` e pelo `z-index`.
  */
  const faixaRef = useRef<HTMLDivElement>(null);
  const visivel = !online || voltou;
  useEffect(() => {
    const faixa = faixaRef.current;
    if (!visivel || !faixa || typeof faixa.showPopover !== "function") return;
    if (faixa.matches(":popover-open")) faixa.hidePopover();
    faixa.showPopover();
  }, [visivel, online, barradas]);

  if (!visivel) return null;

  return (
    <div
      ref={faixaRef}
      popover="manual"
      className={cn(
        CAMADA.aviso,
        // Desfaz o que o navegador põe em todo popover (centralizado, com
        // borda e fundo próprios): aqui é uma faixa presa ao topo.
        "fixed inset-x-0 bottom-auto top-0 m-0 w-full max-w-none border-0",
        "px-4 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] text-sm font-semibold shadow-[0_8px_24px_-12px_rgb(0_0_0/0.5)]",
        online ? "bg-stock text-on-ink" : "bg-danger text-on-danger",
      )}
    >
      {online ? (
        <p role="status" className="mx-auto max-w-3xl text-center">
          A internet voltou. Pode continuar.
        </p>
      ) : barradas > 0 ? (
        <p key={barradas} role="alert" className="mx-auto max-w-3xl animate-zoom-in text-center">
          Não foi salvo: sem internet. Espere o sinal voltar e tente de novo.
        </p>
      ) : (
        <p role="alert" className="mx-auto max-w-3xl text-center">
          Sem internet. O que você fizer agora não será salvo — espere o sinal voltar.
        </p>
      )}
    </div>
  );
}

/**
 * Painel de identidade da entrada: duas estantes com brilho, ondas ao fundo e
 * a frase de efeito. Só aparece no computador; no celular a tela é o formulário.
 *
 * Tudo é SVG desenhado aqui, na paleta do sistema: o amarelo da sinalização e o
 * branco da marca. Não depende de imagem externa.
 */
export function Hero() {
  return (
    <div aria-hidden="true" className="relative hidden flex-col items-center justify-center overflow-hidden px-12 lg:flex">
      <svg
        viewBox="0 0 900 600"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full text-rail-ink/15"
      >
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={`M-20 ${180 + i * 70} C 180 ${100 + i * 70}, 320 ${300 + i * 70}, 480 ${200 + i * 70} S 760 ${110 + i * 70}, 920 ${210 + i * 70}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          />
        ))}
      </svg>

      <div className="relative w-full max-w-xl">
        <svg viewBox="0 0 480 360" className="w-full drop-shadow-[0_0_18px_rgb(242_180_0/0.35)]">
          <Estante x={40} y={60} cor="#f2b400" />
          <Estante x={220} y={110} cor="#e7edf3" brilho="rgb(231 237 243 / 0.35)" />
        </svg>

        <p className="font-signage mt-10 text-center text-5xl font-bold leading-[1.05] text-rail-ink">
          Cada medicamento
          <br />
          no seu <span className="text-signal">endereço.</span>
        </p>
        <p className="mx-auto mt-4 max-w-md text-center text-rail-ink/65">
          Logística inteligente e distribuição ágil de medicamentos para a sua empresa.
        </p>
      </div>
    </div>
  );
}

/** Uma estante de quatro andares, vista de frente com a lateral em perspectiva. */
function Estante({ x, y, cor, brilho }: { x: number; y: number; cor: string; brilho?: string }) {
  const w = 170;
  const h = 230;
  const dx = 48;
  const dy = -22;
  const andares = 4;
  const colunas = 3;
  const passoY = h / andares;
  const passoX = w / colunas;

  return (
    <g>
      {/* Lateral */}
      <polygon
        points={`${x + w},${y} ${x + w + dx},${y + dy} ${x + w + dx},${y + h + dy} ${x + w},${y + h}`}
        fill="rgb(21 33 44 / 0.9)"
        stroke={cor}
        strokeWidth="2"
        strokeOpacity="0.8"
      />
      {/* Frente */}
      <rect x={x} y={y} width={w} height={h} fill="rgb(21 33 44 / 0.85)" stroke={cor} strokeWidth="2.5" />
      {Array.from({ length: andares - 1 }, (_, a) => (
        <line
          key={`andar-${a}`}
          x1={x}
          x2={x + w}
          y1={y + (a + 1) * passoY}
          y2={y + (a + 1) * passoY}
          stroke={cor}
          strokeWidth="2"
          strokeOpacity="0.7"
        />
      ))}
      {/* Caixas: uma sim, uma não, para não virar parede. Uma posição sinalizada em destaque. */}
      {Array.from({ length: andares }, (_, a) =>
        Array.from({ length: colunas }, (_, c) => {
          if ((a + c) % 3 === 0) return null;
          const destaque = a === 1 && c === 2;
          return (
            <rect
              key={`caixa-${a}-${c}`}
              x={x + c * passoX + 12}
              y={y + a * passoY + 14}
              width={passoX - 24}
              height={passoY - 28}
              rx="3"
              fill={cor}
              fillOpacity={destaque ? 0.95 : 0.22}
              stroke={cor}
              strokeOpacity="0.5"
            />
          );
        }),
      )}
      {brilho && (
        <rect x={x - 6} y={y - 6} width={w + 12} height={h + 12} rx="6" fill="none" stroke={brilho} strokeWidth="6" />
      )}
    </g>
  );
}

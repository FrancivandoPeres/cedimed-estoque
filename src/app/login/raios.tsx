/**
 * Raios de luz diagonais atrás do conteúdo da entrada. São decorativos: ficam
 * fora da leitura e não recebem toque.
 *
 * Leve de propósito: sem filtro de desfoque (que o aparelho recalcula a cada
 * quadro) e com a animação numa camada própria, que o navegador move sem
 * redesenhar a tela. O brilho é feito com uma linha mais grossa e mais
 * transparente por baixo de cada raio.
 */
const RAIOS = [
  { x: -260, largura: 2, cor: "#f2b400", opacidade: 0.5 },
  { x: -40, largura: 1, cor: "#e7edf3", opacidade: 0.25 },
  { x: 120, largura: 3, cor: "#f2b400", opacidade: 0.35 },
  { x: 290, largura: 1.5, cor: "#e7edf3", opacidade: 0.3 },
  { x: 460, largura: 2.5, cor: "#f2b400", opacidade: 0.4 },
  { x: 640, largura: 1, cor: "#e7edf3", opacidade: 0.2 },
  { x: 800, largura: 2, cor: "#f2b400", opacidade: 0.3 },
];

export function Raios() {
  return (
    // No computador os raios saem: só o celular os mostra.
    <div aria-hidden="true" className="raios-animados pointer-events-none absolute inset-y-0 -inset-x-[12%] lg:hidden">
      <svg viewBox="0 0 1000 1400" preserveAspectRatio="xMidYMid slice" className="size-full">
        {RAIOS.map((raio) => (
          <g key={raio.x}>
            {/* Brilho: linha larga e quase transparente por baixo do raio fino. */}
            <line
              x1={raio.x}
              y1={-200}
              x2={raio.x + 1000}
              y2={1400}
              stroke={raio.cor}
              strokeWidth={raio.largura * 8}
              strokeOpacity={raio.opacidade * 0.12}
            />
            <line
              x1={raio.x}
              y1={-200}
              x2={raio.x + 1000}
              y2={1400}
              stroke={raio.cor}
              strokeWidth={raio.largura}
              strokeOpacity={raio.opacidade}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

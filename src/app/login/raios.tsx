/**
 * Raios de luz diagonais atrás do conteúdo da entrada. São decorativos: ficam
 * fora da leitura e não recebem toque.
 *
 * Os raios são linhas finas com brilho (um filtro de desfoque por baixo), em
 * amarelo da sinalização e branco da marca. O grupo inteiro desliza de leve.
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
    <svg
      aria-hidden="true"
      viewBox="0 0 1000 1400"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 size-full"
    >
      <defs>
        <filter id="raios-brilho" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <g className="raios-animados">
        {RAIOS.map((raio) => (
          <line
            key={raio.x}
            x1={raio.x}
            y1={-200}
            x2={raio.x + 1000}
            y2={1400}
            stroke={raio.cor}
            strokeWidth={raio.largura}
            strokeOpacity={raio.opacidade}
            filter="url(#raios-brilho)"
          />
        ))}
        {/* Um feixe mais largo e suave, para dar profundidade aos finos. */}
        <line x1={300} y1={-200} x2={1300} y2={1400} stroke="#f2b400" strokeWidth={60} strokeOpacity={0.06} filter="url(#raios-brilho)" />
      </g>
    </svg>
  );
}

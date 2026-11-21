/**
 * Junta o sistema em dois arquivos, para leitura.
 *
 *   data/cedimed-codigo-principal.md   só código
 *   data/cedimed-documentacao.md       só a prosa
 *
 * Dois arquivos e não um: quem abre o principal quer ler código, e um README
 * no meio quebra a leitura — além de os títulos internos dele entrarem no
 * mesmo nível dos nomes de arquivo, fazendo parecer que existe um arquivo
 * chamado "Primeiros passos".
 *
 * Cada arquivo vira um bloco com a linguagem marcada, para o editor colorir
 * como colore no projeto. No topo de cada arquivo gerado há um índice com
 * links, e cada grupo e cada arquivo traz uma linha explicando o que é.
 *
 * A explicação de um arquivo sai do comentário de abertura dele (o primeiro
 * bloco /** ... *\/ ou // no começo). Assim o texto fica junto do código e
 * não precisa ser escrito de novo aqui.
 *
 * Rode `npm run codigo` depois de mexer em qualquer coisa: os dois são
 * refeitos do zero, então nunca ficam contando uma versão antiga do sistema.
 *
 * No fim, o script confere o resultado contra a lista do Git e reclama de
 * qualquer arquivo que não tenha entrado em nenhum dos dois sem estar na
 * lista de descartes aqui embaixo. Arquivo novo nunca some calado.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DESTINO = join(RAIZ, "data", "cedimed-codigo-principal.md");
const DESTINO_DOC = join(RAIZ, "data", "cedimed-documentacao.md");

/** A ordem aqui é a ordem de leitura: do alicerce até a tela. */
const GRUPOS = [
  {
    titulo: "Configuração",
    resumo:
      "Como o projeto é montado: dependências, scripts, build, testes, variáveis de ambiente e as regras do editor e das ferramentas.",
    arquivos: [
      "package.json",
      "next.config.ts",
      "tsconfig.json",
      "vitest.config.ts",
      "vercel.json",
      "drizzle.config.ts",
      "eslint.config.mjs",
      "postcss.config.mjs",
      ".env.example",
      ".gitignore",
      "scripts/exportar-codigo.mjs",
      ".githooks/pre-commit",
      ".claude/settings.json",
    ],
  },
  {
    titulo: "Banco de dados",
    resumo:
      "Tabelas (schema), conexão com o banco, backup e restauração. Os comandos de linha de comando ficam em cli/.",
    pasta: "src/db",
    extensoes: [".ts"],
  },
  {
    titulo: "Migrações",
    resumo: "Arquivos SQL gerados pelo drizzle-kit: a história de como o banco chegou à forma atual.",
    pasta: "drizzle",
    extensoes: [".sql"],
    raso: true,
  },
  {
    titulo: "Proxy",
    resumo: "Porta de entrada de cada requisição: decide quem pode passar antes de chegar às telas.",
    arquivos: ["src/proxy.ts"],
  },
  {
    titulo: "Regras de negócio",
    resumo:
      "A lógica do estoque, dos pedidos, do acesso e do galpão, sem nada de tela. É aqui que está o que o sistema faz de verdade.",
    pasta: "src/modules",
    extensoes: [".ts"],
  },
  {
    titulo: "Utilitários",
    resumo: "Funções pequenas e genéricas, como formatação de números e datas, usadas em qualquer lugar.",
    pasta: "src/lib",
    extensoes: [".ts"],
  },
  {
    titulo: "Estilos",
    resumo: "Cores, tipografia e tema visual do sistema.",
    arquivos: ["src/app/globals.css"],
  },
  {
    titulo: "Componentes",
    resumo:
      "Peças de tela reutilizáveis, organizadas por área: estoque, pedidos, acesso, mapa, cabeçalho e menu.",
    pasta: "src/components",
    extensoes: [".ts", ".tsx"],
  },
  {
    titulo: "Telas e rotas",
    resumo:
      "Cada página do sistema. O nome da pasta define o endereço; os arquivos ao lado são partes da própria tela.",
    pasta: "src/app",
    extensoes: [".ts", ".tsx"],
  },
  // Os testes ficam por último: quem lê o sistema lê primeiro o que ele faz.
  {
    titulo: "Testes",
    resumo: "Testes automáticos. Mostram os casos que o sistema precisa cumprir.",
    testes: true,
  },
];

/** O arquivo vizinho: a prosa que explica o sistema, fora do caminho de quem lê código. */
const GRUPOS_DOC = [
  {
    titulo: "Documentação",
    resumo: "O que o sistema faz, como rodar e como está montado. Leia antes de mexer na arquitetura.",
    arquivos: ["README.md", "docs/ARQUITETURA.md"],
  },
  {
    titulo: "Instruções de ferramenta",
    resumo: "Regras para as ferramentas de IA que trabalham no projeto.",
    arquivos: ["AGENTS.md", "CLAUDE.md"],
  },
];

const CABECALHO_CODIGO = {
  titulo: "Código do CEDIMED Estoque",
  intro:
    "Todo o código do sistema, na ordem de leitura: configuração e banco primeiro, depois as regras de negócio, os componentes e as telas, e por fim os testes. Cada grupo tem um resumo, e cada arquivo traz uma linha explicando o que ele faz, tirada do comentário no começo dele.\n\n" +
    "> Gerado por `scripts/exportar-codigo.mjs`. Não edite este arquivo à mão: a próxima exportação apaga a mudança. Para mudar o que aparece aqui, mude o script ou o comentário do próprio arquivo.",
};

const CABECALHO_DOC = {
  titulo: "Documentação do CEDIMED Estoque",
  intro:
    "A prosa do sistema: como ele funciona, como rodar e as instruções para as ferramentas de IA. Gerado pelo mesmo script, em arquivo separado do código.\n\n" +
    "> Não edite este arquivo à mão: a próxima exportação apaga a mudança.",
};

/**
 * O que fica de fora de propósito — e só isso.
 *
 *   package-lock.json   10 mil linhas escritas pelo npm, não por nós
 *   drizzle/meta/       fotografias do schema que o drizzle-kit gera sozinho
 *   imagens e fontes    não são texto, não cabem num bloco de código
 *
 * A prosa não está aqui: ela sai no arquivo vizinho, pela lista GRUPOS_DOC.
 */
const DESCARTES = [
  { padrao: /^package-lock\.json$/, motivo: "gerado pelo npm" },
  { padrao: /^drizzle\/meta\//, motivo: "gerado pelo drizzle-kit" },
  { padrao: /^\.vscode\//, motivo: "preferência do editor, não é código do sistema" },
  { padrao: /\.(png|jpe?g|svg|ico|webp|gif|woff2?|ttf|db)$/i, motivo: "arquivo binário" },
];

const LINGUAGEM = {
  ".ts": "ts",
  ".tsx": "tsx",
  ".sql": "sql",
  ".css": "css",
  ".json": "json",
  ".mjs": "js",
  ".md": "md",
  ".example": "ini",
};

/** Arquivos sem extensão, ou cujo nome inteiro é a extensão. */
const LINGUAGEM_POR_NOME = {
  "pre-commit": "sh",
  ".gitignore": "ini",
};

function linguagemDe(caminho) {
  const base = caminho.slice(caminho.lastIndexOf("/") + 1);
  const ponto = base.lastIndexOf(".");
  // ponto <= 0 cobre "pre-commit" (nenhum) e ".gitignore" (só o do começo).
  if (ponto <= 0) return LINGUAGEM_POR_NOME[base] ?? "";
  return LINGUAGEM[base.slice(ponto)] ?? "";
}

const ehTeste = (caminho) => /\.test\.tsx?$/.test(caminho) || caminho.startsWith("src/test/");

function listar(pasta, extensoes, raso) {
  const achados = [];
  const andar = (dir) => {
    for (const entrada of readdirSync(dir, { withFileTypes: true })) {
      const cheio = join(dir, entrada.name);
      if (entrada.isDirectory()) {
        if (!raso) andar(cheio);
        continue;
      }
      const rel = relative(RAIZ, cheio).split("\\").join("/");
      if (extensoes.some((ext) => rel.endsWith(ext))) achados.push(rel);
    }
  };
  andar(join(RAIZ, pasta));
  return achados.sort();
}

function existe(caminho) {
  try {
    return statSync(join(RAIZ, caminho)).isFile();
  } catch {
    return false;
  }
}

/**
 * A cerca precisa ser maior que a maior sequência de crases do arquivo, senão
 * um README cheio de exemplos de código parte o bloco ao meio.
 */
function cerca(conteudo) {
  let maior = 0;
  for (const corrida of conteudo.match(/`+/g) ?? []) maior = Math.max(maior, corrida.length);
  return "`".repeat(Math.max(3, maior + 1));
}

/**
 * Âncora no formato que o GitHub e o editor usam para os títulos: minúsculas,
 * sem pontuação, espaços viram traço. É o que faz os links do índice funcionarem.
 */
function ancora(texto) {
  return texto
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

/**
 * Primeiro parágrafo do comentário de abertura do arquivo, se houver. Pula
 * diretivas como "use client", que vêm antes do comentário.
 */
function resumoDoArquivo(conteudo) {
  const semDiretiva = conteudo.replace(/^\s*(["']use (client|server)["'];?\s*)+/, "");
  let trecho = "";
  const bloco = semDiretiva.match(/^\s*\/\*\*?([\s\S]*?)\*\//);
  if (bloco) {
    trecho = bloco[1].replace(/^\s*\*[ \t]?/gm, "");
  } else {
    const linhas = semDiretiva.match(/^\s*(\/\/.*\n?)+/);
    if (linhas) trecho = linhas[0].replace(/^\s*\/\/[ \t]?/gm, "");
  }
  const paragrafo = trecho.trim().split(/\n\s*\n/)[0] ?? "";
  const limpo = paragrafo.replace(/\s+/g, " ").trim();
  if (!limpo) return "";
  return limpo.length > 260 ? `${limpo.slice(0, 257).trimEnd()}...` : limpo;
}

/**
 * Sem comentário de abertura, o arquivo ainda diz o que oferece: a lista do
 * que ele exporta. Não é uma explicação, mas aponta o que procurar nele.
 */
function exportacoesDe(conteudo) {
  const nomes = [];
  for (const m of conteudo.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|type|interface|class|enum)\s+(\w+)/gm)) {
    nomes.push(m[1]);
  }
  if (nomes.length === 0) return "";
  const mostrados = nomes.slice(0, 12).join(", ");
  const resto = nomes.length > 12 ? ` e mais ${nomes.length - 12}` : "";
  return `Exporta: ${mostrados}${resto}.`;
}

function bloco(caminho) {
  const conteudo = readFileSync(join(RAIZ, caminho), "utf8").replace(/\s+$/, "");
  const cercado = cerca(conteudo);
  const resumo = resumoDoArquivo(conteudo) || exportacoesDe(conteudo);
  const descricao = resumo ? `${resumo}\n\n` : "";
  return `## ${caminho}\n\n${descricao}${cercado}${linguagemDe(caminho)}\n${conteudo}\n${cercado}\n`;
}

const todosOsTestes = listar("src", [".ts", ".tsx"], false).filter(ehTeste);

/** Quais arquivos cada grupo traz, na ordem de leitura. Grupo vazio some. */
function coletar(grupos) {
  const secoes = [];
  for (const grupo of grupos) {
    let arquivos;
    if (grupo.testes) {
      arquivos = todosOsTestes;
    } else if (grupo.arquivos) {
      arquivos = grupo.arquivos.filter(existe);
    } else {
      arquivos = listar(grupo.pasta, grupo.extensoes, grupo.raso).filter((a) => !ehTeste(a));
    }
    if (arquivos.length === 0) continue;
    secoes.push({ titulo: grupo.titulo, resumo: grupo.resumo ?? "", arquivos });
  }
  return secoes;
}

/** Monta um arquivo: cabeçalho, índice com links, e depois cada grupo e seus arquivos. */
function montar(grupos, destino, cabecalho) {
  const secoes = coletar(grupos);
  const incluidos = secoes.flatMap((s) => s.arquivos);
  const linhas = incluidos.reduce(
    (total, a) => total + readFileSync(join(RAIZ, a), "utf8").split("\n").length,
    0,
  );

  const partes = [
    `# ${cabecalho.titulo}\n\n${cabecalho.intro}\n\n${incluidos.length} arquivos, ${linhas} linhas.\n`,
    "## Índice\n",
  ];
  for (const s of secoes) {
    partes.push(`- [${s.titulo}](#${ancora(s.titulo)}): ${s.arquivos.length} arquivo(s)`);
    for (const a of s.arquivos) partes.push(`  - [${a}](#${ancora(a)})`);
  }

  for (const s of secoes) {
    partes.push(`# ${s.titulo}\n`);
    if (s.resumo) partes.push(`${s.resumo}\n`);
    for (const a of s.arquivos) partes.push(bloco(a));
  }

  writeFileSync(destino, partes.join("\n"), "utf8");
  console.log(`${relative(RAIZ, destino)}: ${incluidos.length} arquivos`);
  return incluidos;
}

const incluidos = [
  ...montar(GRUPOS, DESTINO, CABECALHO_CODIGO),
  ...montar(GRUPOS_DOC, DESTINO_DOC, CABECALHO_DOC),
];

/* Conferência: tudo que o Git conhece está no arquivo ou na lista de descartes? */
const noGit = execFileSync("git", ["ls-files"], { cwd: RAIZ, encoding: "utf8" })
  .split("\n")
  .map((linha) => linha.trim())
  .filter(Boolean);

const dentro = new Set(incluidos);
const faltando = noGit.filter(
  (arquivo) => !dentro.has(arquivo) && !DESCARTES.some((d) => d.padrao.test(arquivo)),
);

if (faltando.length > 0) {
  console.error(`\nFicaram de fora ${faltando.length} arquivo(s) do Git:`);
  for (const arquivo of faltando) console.error(`  ${arquivo}`);
  console.error("\nAcrescente cada um a um grupo de GRUPOS, ou a DESCARTES com o motivo.");
  process.exitCode = 1;
}

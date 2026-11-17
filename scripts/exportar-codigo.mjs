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
 * como colore no projeto.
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
  { titulo: "Banco de dados", pasta: "src/db", extensoes: [".ts"] },
  { titulo: "Migrações", pasta: "drizzle", extensoes: [".sql"], raso: true },
  { titulo: "Configuração de negócio", pasta: "src/config", extensoes: [".ts"] },
  { titulo: "Proxy", arquivos: ["src/proxy.ts"] },
  { titulo: "Regras de negócio", pasta: "src/modules", extensoes: [".ts"] },
  { titulo: "Utilitários", pasta: "src/lib", extensoes: [".ts"] },
  { titulo: "Estilos", arquivos: ["src/app/globals.css"] },
  { titulo: "Componentes", pasta: "src/components", extensoes: [".ts", ".tsx"] },
  { titulo: "Telas e rotas", pasta: "src/app", extensoes: [".ts", ".tsx"] },
  // Os testes ficam por último: quem lê o sistema lê primeiro o que ele faz.
  { titulo: "Testes", testes: true },
];

/** O arquivo vizinho: a prosa que explica o sistema, fora do caminho de quem lê código. */
const GRUPOS_DOC = [
  { titulo: "Documentação", arquivos: ["README.md", "docs/ARQUITETURA.md"] },
  { titulo: "Instruções de ferramenta", arquivos: ["AGENTS.md", "CLAUDE.md"] },
];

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

function bloco(caminho) {
  const conteudo = readFileSync(join(RAIZ, caminho), "utf8").replace(/\s+$/, "");
  const cercado = cerca(conteudo);
  return `## ${caminho}\n\n${cercado}${linguagemDe(caminho)}\n${conteudo}\n${cercado}\n`;
}

const todosOsTestes = listar("src", [".ts", ".tsx"], false).filter(ehTeste);

/** Monta um arquivo a partir de uma lista de grupos; devolve o que entrou nele. */
function montar(grupos, destino) {
  const incluidos = [];
  const partes = [];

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

    partes.push(`# ${grupo.titulo}\n`);
    for (const arquivo of arquivos) {
      partes.push(bloco(arquivo));
      incluidos.push(arquivo);
    }
  }

  writeFileSync(destino, partes.join("\n"), "utf8");
  console.log(`${relative(RAIZ, destino)}: ${incluidos.length} arquivos`);
  return incluidos;
}

const incluidos = [...montar(GRUPOS, DESTINO), ...montar(GRUPOS_DOC, DESTINO_DOC)];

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

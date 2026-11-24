"use client";

import { useActionState, useState } from "react";
import { chave, ClienteCombobox, type ClienteConhecido } from "@/components/orders/cliente-combobox";
import { Button } from "@/components/ui/button";
import { Field, inputClasses } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { criarPedidoAction, type NovoPedidoState } from "@/modules/orders/actions";
import { digits, isValidCpf, NOTES_MAX } from "@/modules/orders/order-schema";
import { isValidCnpj } from "@/modules/suppliers/cnpj";

/*
  Máscaras que se montam enquanto a pessoa digita. Só número entra — letra,
  ponto e traço digitados ou colados somem — e nunca passa da quantidade
  certa: 14 no documento, 11 no telefone. A pontuação é desenhada pela tela.
*/

/** 000.000.000-00 até 11 números; daí em diante, 00.000.000/0000-00. */
function mascaraDocumento(valor: string) {
  const d = digits(valor).slice(0, 14);
  if (d.length <= 11) {
    if (d.length <= 3) return d;
    if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
    if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}${d.length > 12 ? `-${d.slice(12)}` : ""}`;
}

/** (00) 0000-0000 com 10 números; (00) 00000-0000 com 11. */
function mascaraTelefone(valor: string) {
  const d = digits(valor).slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  const meio = d.length === 11 ? 5 : 4;
  const local = d.slice(2);
  return local.length <= meio
    ? `(${d.slice(0, 2)}) ${local}`
    : `(${d.slice(0, 2)}) ${local.slice(0, meio)}-${local.slice(meio)}`;
}

/** "falta 1 número", "faltam 3 números". */
const faltam = (n: number) => (n === 1 ? "falta 1 número" : `faltam ${n} números`);
const primeiraMaiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

type Situacao = { texto: string; tom: "neutro" | "ok" | "erro"; completo: boolean };

function situacaoDocumento(valor: string): Situacao {
  const d = digits(valor);
  if (d.length === 0) return { texto: "Só números: 11 do CPF ou 14 do CNPJ.", tom: "neutro", completo: true };
  if (d.length < 11) return { texto: `CPF: ${faltam(11 - d.length)}.`, tom: "neutro", completo: false };
  if (d.length === 11) {
    return isValidCpf(d)
      ? { texto: "CPF válido.", tom: "ok", completo: true }
      : { texto: "CPF com número errado. Confira.", tom: "erro", completo: false };
  }
  if (d.length < 14) return { texto: `CNPJ: ${faltam(14 - d.length)}.`, tom: "neutro", completo: false };
  return isValidCnpj(d)
    ? { texto: "CNPJ válido.", tom: "ok", completo: true }
    : { texto: "CNPJ com número errado. Confira.", tom: "erro", completo: false };
}

function situacaoTelefone(valor: string): Situacao {
  const d = digits(valor);
  if (d.length === 0) return { texto: "Com DDD: 10 números (fixo) ou 11 (celular).", tom: "neutro", completo: true };
  if (d.length < 10) return { texto: `${primeiraMaiuscula(faltam(10 - d.length))}, contando o DDD.`, tom: "neutro", completo: false };
  return { texto: d.length === 11 ? "Celular completo." : "Telefone fixo completo.", tom: "ok", completo: true };
}

const TOM = { neutro: "text-steel", ok: "text-stock font-semibold", erro: "text-danger font-semibold" } as const;

export function NovoPedidoForm({ clientes }: { clientes: ClienteConhecido[] }) {
  const [state, action, pending] = useActionState<NovoPedidoState, FormData>(criarPedidoAction, undefined);
  const [documento, setDocumento] = useState(() => mascaraDocumento(state?.values?.customerDocument ?? ""));
  const [telefone, setTelefone] = useState(() => mascaraTelefone(state?.values?.customerPhone ?? ""));
  // Depois de tentar salvar, o que está incompleto aparece em vermelho.
  const [tentou, setTentou] = useState(false);
  const doc = situacaoDocumento(documento);
  const tel = situacaoTelefone(telefone);
  /**
   * Dados que vieram do cadastro do cliente, para poder tirá-los quando o nome muda.
   * Só o que foi preenchido aqui é apagado: o que a pessoa digitou por conta própria fica.
   */
  const [doCadastro, setDoCadastro] = useState<{ documento: string; telefone: string } | null>(null);

  /**
   * Confere o nome a cada letra. Bateu com um cliente cadastrado: preenche CPF/CNPJ
   * e telefone na hora. Deixou de bater (ou apagou o nome): tira o que tinha vindo do cadastro.
   */
  function clienteDigitado(nome: string) {
    const achado = clientes.find((c) => chave(c.name) === chave(nome));
    if (achado) {
      const novoDocumento = achado.document ? mascaraDocumento(achado.document) : documento;
      const novoTelefone = achado.phone ? mascaraTelefone(achado.phone) : telefone;
      setDocumento(novoDocumento);
      setTelefone(novoTelefone);
      // Só marca como "do cadastro" o que o cadastro trouxe de fato.
      setDoCadastro({
        documento: achado.document ? novoDocumento : "",
        telefone: achado.phone ? novoTelefone : "",
      });
      return;
    }
    if (doCadastro) {
      if (doCadastro.documento && digits(documento) === digits(doCadastro.documento)) setDocumento("");
      if (doCadastro.telefone && digits(telefone) === digits(doCadastro.telefone)) setTelefone("");
      setDoCadastro(null);
    }
  }

  const erro = (campo: "customerName" | "customerDocument" | "customerPhone" | "notes") => state?.errors?.[campo];
  const a11y = (campo: "customerName" | "customerDocument" | "customerPhone" | "notes") => ({
    id: campo,
    name: campo,
    defaultValue: state?.values?.[campo],
    "aria-invalid": Boolean(erro(campo)),
    "aria-describedby": erro(campo) ? `${campo}-erro` : undefined,
  });

  return (
    <form
      action={action}
      noValidate
      onSubmit={(evento) => {
        // Número pela metade não sai daqui: o servidor recusaria do mesmo jeito.
        if (!doc.completo || !tel.completo) {
          evento.preventDefault();
          setTentou(true);
          document.getElementById(doc.completo ? "customerPhone" : "customerDocument")?.focus();
        }
      }}
      className="space-y-6 rounded-[var(--radius-panel)] border border-line bg-surface p-5 sm:p-6">
      {state?.message && (
        <p role="alert" className="rounded-[var(--radius-panel)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          {state.message}
        </p>
      )}

      <Field
        label="Cliente"
        htmlFor="customerName"
        errors={erro("customerName")}
        hint="Pessoa ou empresa. Cliente que já pediu antes aparece enquanto você digita."
      >
        <ClienteCombobox
          id="customerName"
          defaultValue={state?.values?.customerName}
          clientes={clientes}
          invalido={Boolean(erro("customerName"))}
          descricao={erro("customerName") ? "customerName-erro" : undefined}
          onEscolher={(cliente) => clienteDigitado(cliente.name)}
          onTextoMudar={clienteDigitado}
        />
      </Field>

      {/* Os dois opcionais lado a lado do `sm` para cima; no celular, um embaixo do outro. */}
      <div className="grid gap-6 sm:grid-cols-2">
        <CampoComMascara
          id="customerDocument"
          rotulo="CPF ou CNPJ (opcional)"
          valor={documento}
          aoMudar={(v) => setDocumento(mascaraDocumento(v))}
          situacao={doc}
          tentou={tentou}
          erroDoServidor={erro("customerDocument")?.[0]}
          placeholder="000.000.000-00"
          maxLength={18}
        />
        <CampoComMascara
          id="customerPhone"
          rotulo="Telefone (opcional)"
          valor={telefone}
          aoMudar={(v) => setTelefone(mascaraTelefone(v))}
          situacao={tel}
          tentou={tentou}
          erroDoServidor={erro("customerPhone")?.[0]}
          placeholder="(00) 00000-0000"
          maxLength={15}
          tipo="tel"
        />
      </div>

      <Field label="Observação (opcional)" htmlFor="notes" errors={erro("notes")} hint="Ex.: retirar na quinta; entregar no setor de enfermagem.">
        <textarea {...a11y("notes")} rows={3} maxLength={NOTES_MAX} className={`${inputClasses} h-auto py-2`} />
      </Field>

      <div className="border-t border-line pt-5">
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {pending ? "Abrindo…" : "Abrir pedido"}
        </Button>
      </div>
    </form>
  );
}

function CampoComMascara({
  id,
  rotulo,
  valor,
  aoMudar,
  situacao,
  tentou,
  erroDoServidor,
  placeholder,
  maxLength,
  tipo = "text",
}: {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  situacao: Situacao;
  tentou: boolean;
  erroDoServidor?: string;
  placeholder: string;
  maxLength: number;
  tipo?: "text" | "tel";
}) {
  // Incompleto só vira erro depois de tentar salvar; número errado é erro na hora.
  const tom = erroDoServidor || (tentou && !situacao.completo) ? "erro" : situacao.tom;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-ink">
        {rotulo}
      </label>
      <input
        id={id}
        name={id}
        type={tipo}
        inputMode="numeric"
        autoComplete="off"
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        aria-invalid={tom === "erro"}
        aria-describedby={`${id}-situacao`}
        className={`${inputClasses} tabular`}
      />
      <p id={`${id}-situacao`} aria-live="polite" className={cn("mt-1 text-xs", TOM[tom])}>
        {erroDoServidor ?? situacao.texto}
      </p>
    </div>
  );
}

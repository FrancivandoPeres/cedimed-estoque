"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { LocationPicker } from "@/components/inventory/location-picker";
import { MedicationCombobox } from "@/components/inventory/medication-combobox";
import { SupplierCombobox } from "@/components/inventory/supplier-combobox";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, inputClasses } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { UnsavedWarning } from "@/components/ui/unsaved-warning";
import { avisarQueSalvou } from "@/components/shell/salvo";
import { formatIsoDate, formatNumber } from "@/lib/format";
import { type RegisterStockState, registerStockAction } from "@/modules/inventory/actions";
import {
  STOCK_STATUS_DESCRIPTIONS,
  STOCK_STATUS_LABELS,
  STOCK_STATUS_OPTIONS,
} from "@/modules/inventory/labels";
import type { MedicationSuggestion } from "@/modules/inventory/medication-suggestions";
import type { RegisterStockField } from "@/modules/inventory/register-schema";
import type { MapCorridor } from "@/modules/warehouse/map-types";

/**
 * Cor de cada situação quando ela está marcada. Os nomes completos das classes
 * ficam escritos aqui para o Tailwind encontrá-los na compilação.
 */
const TOM_DA_SITUACAO: Record<string, string> = {
  AVAILABLE: "has-checked:border-stock has-checked:bg-stock-soft/40",
  QUARANTINE: "has-checked:border-attention has-checked:bg-signal-soft/40",
  BLOCKED: "has-checked:border-danger has-checked:bg-danger-soft/40",
};

export function RegisterForm(props: {
  corridors: MapCorridor[];
  defaultPositionId?: string;
  /** Código que um produto novo receberá (o definitivo é gerado ao salvar). */
  nextCode: string;
}) {
  // Salvou: o formulário é desmontado e nasce de novo, vazio, no topo da tela.
  const [ciclo, setCiclo] = useState(0);
  return <CadastroForm key={ciclo} {...props} onSalvo={() => setCiclo((c) => c + 1)} />;
}

function CadastroForm({
  corridors,
  defaultPositionId,
  nextCode,
  onSalvo,
}: {
  corridors: MapCorridor[];
  defaultPositionId?: string;
  nextCode: string;
  onSalvo: () => void;
}) {
  const [state, action, pending] = useActionState<RegisterStockState, FormData>(
    registerStockAction,
    undefined,
  );
  const [product, setProduct] = useState<MedicationSuggestion | null>(null);
  const [location, setLocation] = useState({ key: 0, positionId: defaultPositionId });
  const [lotHint, setLotHint] = useState<string | null>(null);
  const expiryRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [digitou, setDigitou] = useState(false);

  /**
   * Há algo digitado que ainda não foi salvo? Basta um campo preenchido para
   * valer o aviso de saída — perder a nota já conferida é o que mais custa.
   */
  function conferirSeTemConteudo() {
    const formulario = formRef.current;
    if (!formulario) return;
    const preenchido = [...new FormData(formulario).entries()].some(
      ([campo, valor]) =>
        typeof valor === "string" && valor.trim() !== "" && campo !== "status",
    );
    setDigitou(preenchido);
  }

  const value = (field: RegisterStockField) => state?.values?.[field];
  const error = (field: RegisterStockField) => state?.errors?.[field];
  const a11y = (field: RegisterStockField) => ({
    id: field,
    name: field,
    "aria-invalid": Boolean(error(field)),
    "aria-describedby": error(field) ? `${field}-erro` : undefined,
  });

  /*
    Voltou com erro: a tela vai até o primeiro campo errado.

    No celular o formulário tem várias telas de altura e quem toca em Salvar
    está lá no pé. O aviso de erro aparece no topo e o campo errado pode estar
    no meio — dali, o botão parecia simplesmente não ter feito nada.
  */
  useEffect(() => {
    if (!state) return;
    const form = formRef.current;
    const alvo =
      form?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      form?.querySelector<HTMLElement>('[role="alert"]');
    if (!alvo) return;
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    alvo.scrollIntoView({ block: "center", behavior: suave ? "smooth" : "auto" });
    if (alvo.matches("input, select, textarea")) alvo.focus({ preventScroll: true });
  }, [state]);

  // Gravou: confirma na faixa verde, sobe ao topo e pede o formulário limpo.
  useEffect(() => {
    if (!state?.salvo) return;
    avisarQueSalvou(`Medicamento salvo em ${state.salvo.positionCode}. Cadastro limpo para o próximo.`);
    window.scrollTo({ top: 0, behavior: "auto" });
    onSalvo();
    // Só quando chega um resultado novo: não reexecuta a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  /** Lote já conhecido deste produto: completa a validade cadastrada. */
  function handleLotChange(batchNumber: string) {
    const lot = product?.lots.find((l) => l.batchNumber === batchNumber.trim().toUpperCase());
    if (lot && expiryRef.current) {
      expiryRef.current.value = lot.expiryDate;
      setLotHint(`Lote já cadastrado: validade ${formatIsoDate(lot.expiryDate)} preenchida.`);
    } else {
      setLotHint(null);
    }
  }

  return (
    <form
      ref={formRef}
      action={action}
      onInput={conferirSeTemConteudo}
      onChange={conferirSeTemConteudo}
      noValidate
      className="space-y-6"
    >
      {/* Enviando, o aviso sai do caminho: a saída passa a ser desejada. */}
      <UnsavedWarning when={digitou && !pending} />
      {state?.message && (
        <p
          role="alert"
          className="rounded-[var(--radius-panel)] border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          {state.message}
        </p>
      )}

      {/*
       * Duas colunas, como a conferência é feita: à esquerda o que chega (produto,
       * nota, fornecedor, lote); à direita onde vai ficar e em que situação.
       * No celular tudo vira uma coluna só, na mesma ordem.
       */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Panel title="Medicamento e lote">
            <div className="space-y-6 px-5 py-5">
              <section aria-label="Produto" className="space-y-3">
                <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_10rem]">
                  <div>
                    <label htmlFor="name" className="mb-1.5 block text-sm font-semibold text-ink">
                      Nome do medicamento
                    </label>
                    <MedicationCombobox
                      defaultName={value("name")}
                      error={error("name")?.[0]}
                      onSelectedChange={(selected) => {
                        setProduct(selected);
                        setLotHint(null);
                      }}
                    />
                  </div>
                  <div>
                    <p className="mb-1.5 text-sm font-semibold text-ink">Código</p>
                    <p
                      aria-live="polite"
                      className="font-signage tabular flex h-11 items-center rounded-[var(--radius-panel)] border border-line bg-floor px-3 text-xl font-bold"
                    >
                      {product ? product.code : nextCode}
                    </p>
                    <p className="mt-1 text-xs text-steel">
                      {product ? "Código do produto cadastrado." : "Gerado automaticamente ao salvar."}
                    </p>
                  </div>
                </div>

                {product ? (
                  <div className="rounded-[var(--radius-panel)] border border-stock/30 bg-stock-soft px-4 py-3 text-sm">
                    <p className="font-semibold text-stock">
                      Produto já cadastrado. Esta entrada será somada ao {product.code}, sem criar outro cadastro.
                    </p>
                    <p className="mt-1 text-ink-soft">
                      {product.units > 0
                        ? `${formatNumber(product.units)} unidades em estoque.`
                        : "Sem estoque no momento."}
                      {product.lots.length > 0 &&
                        ` Lotes conhecidos: ${product.lots.map((l) => l.batchNumber).join(", ")}.`}
                    </p>
                    {product.positions.length > 0 && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-ink-soft">Guardar no mesmo lugar:</span>
                        {product.positions.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            title={p.sector ? `${p.code} — setor ${p.sector}` : p.code}
                            onClick={() => setLocation((l) => ({ key: l.key + 1, positionId: p.id }))}
                            className="tabular min-h-11 rounded-[var(--radius-slot)] border border-stock/40 bg-surface px-3 py-1 text-left text-ink hover:border-stock lg:min-h-0 lg:px-2.5"
                          >
                            <span className="font-signage block text-sm font-bold">{p.code}</span>
                            {p.sector && (
                              <span className="block text-[0.65rem] font-semibold uppercase tracking-wide text-steel">
                                {p.sector}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-steel">
                    Comece a digitar: os produtos já cadastrados aparecem para escolher. Se não estiver na lista,
                    é um produto novo e recebe o código <span className="font-semibold text-ink">{nextCode}</span>.
                  </p>
                )}
              </section>

              {/*
               * A nota e o fornecedor entram entre o produto e o lote: é a ordem em que
               * a nota fiscal é lida na conferência.
               *
               * Os campos da nota são curtos de propósito — número tem poucos dígitos, e
               * campo largo só convida a olhar o vazio.
               */}
              <section aria-label="Nota fiscal" className="flex flex-wrap gap-x-10 gap-y-5">
                <div className="w-40">
                  <Field
                    label="Número da nota"
                    htmlFor="invoiceNumber"
                    errors={error("invoiceNumber")}
                    hint="Como está impresso na nota."
                  >
                    <input
                      id="invoiceNumber"
                      name="invoiceNumber"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={12}
                      placeholder="128449"
                      defaultValue={value("invoiceNumber")}
                      aria-invalid={Boolean(error("invoiceNumber"))}
                      aria-describedby={error("invoiceNumber") ? "invoiceNumber-erro" : undefined}
                      className={`${inputClasses} tabular`}
                    />
                  </Field>
                </div>
                <div className="w-24">
                  <Field
                    label="Série"
                    htmlFor="invoiceSeries"
                    errors={error("invoiceSeries")}
                    hint="Só o número."
                  >
                    <input
                      id="invoiceSeries"
                      name="invoiceSeries"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={4}
                      placeholder="1"
                      defaultValue={value("invoiceSeries")}
                      aria-invalid={Boolean(error("invoiceSeries"))}
                      aria-describedby={error("invoiceSeries") ? "invoiceSeries-erro" : undefined}
                      className={`${inputClasses} tabular`}
                    />
                  </Field>
                </div>
              </section>

              <section aria-label="Fornecedor">
                <SupplierCombobox
                  defaultName={value("supplierName")}
                  defaultCnpj={value("supplierCnpj")}
                  nameError={error("supplierName")?.[0]}
                  cnpjError={error("supplierCnpj")?.[0]}
                />
              </section>

              <section className="grid gap-5 sm:grid-cols-3" aria-label="Lote">
                <Field
                  label="Lote"
                  htmlFor="batchNumber"
                  errors={error("batchNumber")}
                  hint={lotHint ?? (product?.lots.length ? "Escolha um lote conhecido ou digite um novo." : undefined)}
                >
                  <input
                    {...a11y("batchNumber")}
                    defaultValue={value("batchNumber")}
                    autoComplete="off"
                    list="lotes-conhecidos"
                    onChange={(e) => handleLotChange(e.target.value)}
                    className={`${inputClasses} uppercase placeholder:normal-case`}
                  />
                  <datalist id="lotes-conhecidos">
                    {product?.lots.map((lot) => (
                      <option key={lot.batchNumber} value={lot.batchNumber}>
                        Validade {formatIsoDate(lot.expiryDate)}
                      </option>
                    ))}
                  </datalist>
                </Field>
                <Field label="Data de validade" htmlFor="expiryDate" errors={error("expiryDate")}>
                  <input
                    {...a11y("expiryDate")}
                    ref={expiryRef}
                    type="date"
                    defaultValue={value("expiryDate")}
                    className={inputClasses}
                  />
                </Field>
                <Field label="Quantidade" htmlFor="quantity" errors={error("quantity")} hint="Em unidades.">
                  <input
                    {...a11y("quantity")}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    defaultValue={value("quantity")}
                    className={`${inputClasses} tabular`}
                  />
                </Field>
              </section>
            </div>
          </Panel>

          <Panel title="Observações">
            <div className="px-5 py-5">
              <Field label="Anotações" htmlFor="notes" errors={error("notes")} hint="Opcional. Ex.: armazenar refrigerado.">
                <textarea
                  {...a11y("notes")}
                  rows={3}
                  defaultValue={value("notes")}
                  className={`${inputClasses} h-auto py-2`}
                />
              </Field>
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel>
            <div className="px-5 py-5">
              <LocationPicker
                key={location.key}
                corridors={corridors}
                defaultPositionId={location.key === 0 ? value("positionId") || location.positionId : location.positionId}
                error={error("positionId")?.[0]}
              />
            </div>
          </Panel>

          <Panel title="Situação do lote">
            <fieldset
              aria-describedby={error("status") ? "status-erro" : undefined}
              className="space-y-2 px-5 py-5"
            >
              <legend className="sr-only">Situação do lote</legend>
              {/* Cada opção vem com a explicação à vista: ninguém precisa adivinhar o que escolher. */}
              {STOCK_STATUS_OPTIONS.map((status) => (
                <label
                  key={status}
                  className={`flex cursor-pointer gap-2.5 rounded-[var(--radius-panel)] border border-line bg-surface p-3 hover:border-steel ${TOM_DA_SITUACAO[status] ?? ""}`}
                >
                  <input
                    type="radio"
                    name="status"
                    value={status}
                    defaultChecked={(value("status") ?? "AVAILABLE") === status}
                    className="mt-0.5 size-4 shrink-0 accent-ink"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-ink">
                      {STOCK_STATUS_LABELS[status]}
                    </span>
                    <span className="mt-0.5 block text-xs leading-snug text-steel">
                      {STOCK_STATUS_DESCRIPTIONS[status]}
                    </span>
                  </span>
                </label>
              ))}
              {error("status")?.length ? (
                <p id="status-erro" className="mt-1 text-sm text-danger">
                  {error("status")?.[0]}
                </p>
              ) : null}
            </fieldset>
          </Panel>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-6">
        <ButtonLink href="/medicamentos" variant="secondary" className="w-full sm:w-auto">
          Cancelar
        </ButtonLink>
        {/* No celular, o Salvar ocupa a linha: é o toque mais importante da tela. */}
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {pending ? "Salvando…" : "Salvar medicamento"}
        </Button>
      </div>
    </form>
  );
}

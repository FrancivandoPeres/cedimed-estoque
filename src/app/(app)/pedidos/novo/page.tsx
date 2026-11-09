import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { requirePermission } from "@/modules/auth/dal";
import { listarClientes } from "@/modules/orders/queries";
import { NovoPedidoForm } from "./novo-pedido-form";

export const metadata: Metadata = { title: "Novo pedido" };

export default async function NovoPedidoPage() {
  await requirePermission("stock:move");
  const clientes = await listarClientes();

  return (
    <>
      <Link href="/pedidos" className="mb-3 inline-flex min-h-11 items-center text-sm font-semibold text-steel hover:text-ink lg:min-h-0">
        ← Pedidos
      </Link>
      <PageHeader
        title="Novo pedido"
        description="Primeiro, para quem é. Depois de abrir, você coloca os itens."
      />
      <div className="max-w-2xl">
        <NovoPedidoForm clientes={clientes} />
      </div>
    </>
  );
}

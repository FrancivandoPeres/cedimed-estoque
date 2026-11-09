import { requirePermission } from "@/modules/auth/dal";
import { treatmentName } from "@/modules/auth/display-name";
import { gerarPdfDoPedido, nomeDoPdf } from "@/modules/orders/pedido-pdf";
import { detalhePedido } from "@/modules/orders/queries";

/**
 * O pedido em PDF. Abre no próprio navegador (no celular, no leitor de PDF),
 * de onde se imprime, salva ou compartilha. Quem vê o pedido na tela pode
 * ver o PDF; mais ninguém.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/pedidos/[id]/pdf">,
) {
  const user = await requirePermission("stock:read");
  const { id } = await params;
  const pedido = await detalhePedido(id);
  if (!pedido) return new Response("Pedido não encontrado.", { status: 404 });
  // Cancelado não tem PDF: não houve entrega.
  if (pedido.status === "CANCELED") {
    return new Response("Pedido cancelado não tem PDF.", { status: 404 });
  }

  const pdf = gerarPdfDoPedido(pedido, treatmentName(user));
  return new Response(pdf, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nomeDoPdf(pedido)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

import { renderInvoicePdf } from "@/lib/invoice-pdf";
import { getCurrentUser, toContext } from "@/server/auth";
import { ServiceError } from "@/server/errors";
import { getInvoice } from "@/server/services/invoices";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_request, { params }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to download invoices." }, { status: 401 });
  if (!UUID.test(id)) return Response.json({ error: "Invoice not found." }, { status: 404 });

  try {
    const invoice = await getInvoice(toContext(user), id);
    const bytes = await renderInvoicePdf(invoice);
    const filename = `${invoice.number ?? "draft-invoice"}.pdf`;
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    // Another company's invoice is reported as "not found", the same as one that doesn't exist.
    if (err instanceof ServiceError) return Response.json({ error: err.message }, { status: 404 });
    throw err;
  }
}

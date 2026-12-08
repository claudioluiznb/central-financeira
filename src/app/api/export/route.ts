import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { scopeEntityIds } from "@/lib/selection";
import { listTransactions } from "@/lib/queries";
import { currentMonth, todayISO } from "@/lib/dates";

const esc = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Evita injeção de fórmula ao abrir no Excel.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Não autorizado", { status: 401 });
  const sp = req.nextUrl.searchParams;
  const mes = sp.get("mes");
  const month = mes === "todos" ? undefined : /^\d{4}-\d{2}$/.test(mes ?? "") ? mes! : currentMonth();
  const ids = await scopeEntityIds(user, "lancamentos");
  const rows = await listTransactions(
    {
      entityIds: ids,
      month,
      type: sp.get("tipo") ?? undefined,
      status: (sp.get("status") as "aberto" | "pago" | "vencido") ?? undefined,
      categoryId: Number(sp.get("cat")) || undefined,
      q: sp.get("q") ?? undefined,
      today: todayISO(),
    },
    50000,
  );
  const header = ["Operação", "Tipo", "Vencimento", "Pagamento", "Descrição", "Fornecedor/Cliente", "Categoria", "Conta", "Valor", "Parcela", "Observações"];
  const lines = rows.map(({ tx, entity, category, account }) =>
    [
      entity.name,
      tx.type,
      tx.dueDate,
      tx.paidDate ?? "",
      tx.description,
      tx.counterparty ?? "",
      category?.name ?? "",
      account?.name ?? "",
      ((tx.type === "despesa" ? -tx.amountCents : tx.amountCents) / 100).toFixed(2).replace(".", ","),
      tx.installment ?? "",
      tx.notes ?? "",
    ].map(esc).join(";"),
  );
  const csv = "﻿" + [header.join(";"), ...lines].join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lancamentos-${month ?? "todos"}.csv"`,
    },
  });
}

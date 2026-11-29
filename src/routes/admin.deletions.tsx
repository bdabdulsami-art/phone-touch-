import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { listDeletionRequests, reviewDeletionRequest, type DeletionRequestView } from "@/lib/api";
import { HouseMark } from "@/components/ui";
import { errMsg, formatWhen } from "@/lib/domain";

export const Route = createFileRoute("/admin/deletions")({
  loader: async () => {
    try {
      return await listDeletionRequests();
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (message === "Not Found" || message.includes("Not Found")) throw notFound();
      throw err;
    }
  },
  notFoundComponent: Missing,
  component: DeletionsPage,
});

function Missing() {
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4 text-sm text-muted">الصفحة غير موجودة</main>
  );
}

function DeletionsPage() {
  const initial = Route.useLoaderData();
  const router = useRouter();
  const [rows, setRows] = useState<DeletionRequestView[]>(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  return (
    <div className="min-h-dvh bg-bg">
      <main className="mx-auto w-full max-w-xl space-y-4 px-4 py-8">
        <h1 className="text-2xl font-semibold">طلبات حذف الحساب</h1>
        <p className="text-sm text-muted">المراجعة بتعلّم الطلب فقط. مفيش حذف للحساب أو البيانات من هنا.</p>
        {rows.length === 0 ? <p className="text-sm text-muted">لا توجد طلبات.</p> : null}
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="space-y-1 rounded-xl border border-line bg-bg-elev p-4 text-sm">
              <p className="font-medium">{row.name || "حساب اتحذف"}</p>
              <p dir="ltr" className="text-start">
                {row.email}
              </p>
              {row.phone ? <p dir="ltr">{row.phone}</p> : null}
              {row.shopName ? <p>المحل: {row.shopName}</p> : null}
              <p className="text-muted">
                {row.status === "open" ? "مفتوح" : "تمت المراجعة"} · {formatWhen(row.createdAt)}
              </p>
              {row.status === "open" ? (
                <button
                  type="button"
                  className="mt-2 inline-flex h-10 items-center rounded-md border border-line px-3"
                  disabled={busy === row.id}
                  onClick={() => {
                    setBusy(row.id);
                    setError("");
                    void reviewDeletionRequest({ data: row.id })
                      .then(() => router.invalidate())
                      .then(() => listDeletionRequests())
                      .then(setRows)
                      .catch((err) => setError(errMsg(err)))
                      .finally(() => setBusy(null));
                  }}
                >
                  تمّت المراجعة
                </button>
              ) : null}
            </li>
          ))}
        </ul>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
      </main>
      <HouseMark />
    </div>
  );
}

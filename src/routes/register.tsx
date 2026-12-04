import { Link, Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { safeNext } from "@/lib/return-path";
import { Boot, HouseMark, LegalLinks } from "@/components/ui";

/**
 * صفحة اختيار نوع الحساب — كارتين منفصلين:
 * حساب عميل ← /register/client، وحساب محل ← /register/shop.
 * تسجيل الدخول بقى في صفحة لوحده (/login).
 * الزائر اللي وصل هنا من غير حساب يقدر يرجع يتصفح من زرار «تصفح كزائر».
 *
 * الملف ده هو الـ parent route لصفحتي التسجيل: لما يكون المسار الحالي
 * هو /register نفسه بيعرض الاختيار، ولو كان /register/client أو
 * /register/shop بيعرض صفحة التسجيل المطلوبة من خلال <Outlet />.
 */
export const Route = createFileRoute("/register")({
  validateSearch: (search: Record<string, unknown>) => ({
    next: safeNext(search.next),
  }),
  component: RegisterPage,
});

function RegisterPage() {
  const { user, isPending } = useCurrentUserState();
  const { next } = Route.useSearch();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  if (isPending) return <Boot />;
  if (user) {
    if (typeof window !== "undefined") window.location.replace(next);
    return <Boot />;
  }
  if (pathname !== "/register") return <Outlet />;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center px-4 py-10 pb-28">
      <p className="text-sm text-muted">Phone Touch</p>
      <h1 className="mt-2 text-3xl font-semibold leading-tight">إنشاء حساب جديد</h1>
      <p className="mt-3 max-w-md text-muted">اختار نوع الحساب اللي يناسبك.</p>
      <div className="mt-8 space-y-3">
        <Link
          to="/register/client"
          search={{ next }}
          className="block rounded-xl border border-line bg-bg-elev p-5"
        >
          <p className="text-lg font-semibold">حساب عميل</p>
          <p className="mt-1 text-sm text-muted">
            اطلب صيانة وإكسسوارات، وتابع طلباتك لحد ما جهازك يرجع.
          </p>
        </Link>
        <Link
          to="/register/shop"
          search={{ next }}
          className="block rounded-xl border border-line bg-bg-elev p-5"
        >
          <p className="text-lg font-semibold">حساب محل</p>
          <p className="mt-1 text-sm text-muted">
            سجّل محلك بكود دعوة، ويظهر للعملاء بعد المراجعة.
          </p>
        </Link>
        <p className="text-center text-sm">
          عندك حساب بالفعل؟{" "}
          <Link to="/login" search={{ next }} className="font-medium text-pine underline">
            سجل دخول
          </Link>
        </p>
        <Link
          to="/"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border border-line bg-bg-elev px-4 text-sm font-medium text-ink transition-opacity duration-150 active:opacity-80"
        >
          تصفح كزائر
        </Link>
      </div>
      <footer className="fixed inset-x-0 bottom-0 z-20 bg-bg">
        <div className="py-2">
          <LegalLinks />
        </div>
        <HouseMark />
      </footer>
    </main>
  );
}

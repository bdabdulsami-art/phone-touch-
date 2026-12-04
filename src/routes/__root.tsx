import { createRootRoute, HeadContent, Link, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { PhoneProvider } from "@/components/phone";
import { PwaRegister } from "@/components/pwa-register";
import { AppPushInit } from "@/components/app-push-init";
import { BackButtonHandler } from "@/components/back-button";
import { HouseMark, LegalLinks } from "@/components/ui";
import appCss from "../styles.css?url";

const APP_NAME = "لمسة — Phone Touch";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      {
        name: "description",
        content: "صيانة الموبايل من أقرب محل، بخصم واضح وتتبع للطلب.",
      },
      { name: "theme-color", content: "#1E5A96" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "لمسة" },
    ],
    links: [
      { rel: "icon", type: "image/png", sizes: "64x64", href: "/icons/favicon-64.png" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/icons/icon-192.png" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },

    ],
  }),
  notFoundComponent: NotFoundPage,
  component: () => (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {/* الوضع الليلي قبل أي رسم: بيقرأ الاختيار المحفوظ قبل ما الصفحة
            تترسم، عشان ما يحصلش وميض من الفاتح للغامق. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem("pt-theme")==="dark"){document.documentElement.classList.add("dark")}}catch(e){}})();`,
          }}
        />
        <PreviewHostBridge />
        <PwaRegister />
        <AppPushInit />
        <BackButtonHandler />
        <AuthProvider>
          <PhoneProvider>
            <Outlet />
          </PhoneProvider>
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  ),
});

function NotFoundPage() {
  return (
    <div className="min-h-dvh bg-bg text-ink">
      <main className="mx-auto grid min-h-[70dvh] w-full max-w-xl place-items-center px-4 text-center">
        <div className="space-y-3">
          <p className="text-sm text-muted">404</p>
          <h1 className="text-2xl font-semibold">الصفحة غير موجودة</h1>
          <p className="text-sm text-muted">الرابط مش موجود في لمسة.</p>
          <Link
            to="/"
            className="inline-flex h-11 items-center rounded-md bg-pine px-4 text-sm font-medium text-pine-ink"
          >
            الرئيسية
          </Link>
        </div>
      </main>
      <footer>
        <div className="py-3">
          <LegalLinks />
        </div>
        <HouseMark />
      </footer>
    </div>
  );
}

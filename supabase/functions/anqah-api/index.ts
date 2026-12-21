// أناقة — public API (Supabase Edge Function). Serves the Android APK and the web app.
// Routes keep the same request/response shapes as the former Next.js /api/* handlers.
import { CORS, fail } from "./core.ts";
import { authRoute, productsRoute, cartRoute, favoritesRoute, reviewsRoute, notificationsRoute, addressesRoute } from "./routes_public.ts";
import { ordersRoute } from "./routes_orders.ts";
import { paymentsRoute, returnsRoute } from "./routes_payments_returns.ts";
import { adminRoute } from "./routes_admin.ts";

function routeOf(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  const i = parts.indexOf("anqah-api");
  const rest = i >= 0 ? parts.slice(i + 1) : parts;
  return "/" + rest.join("/");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url);
  const route = routeOf(url.pathname);
  try {
    switch (route) {
      case "/api/health":
      case "/health":
        return new Response(
          JSON.stringify({ ok: true, app: "anqah", backend: "supabase-edge-function", time: new Date().toISOString() }),
          { headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } },
        );
      case "/api/auth": return await authRoute(req);
      case "/api/products": return await productsRoute(req, url);
      case "/api/cart": return await cartRoute(req);
      case "/api/favorites": return await favoritesRoute(req);
      case "/api/orders": return await ordersRoute(req, url);
      case "/api/payments": return await paymentsRoute(req, url);
      case "/api/returns": return await returnsRoute(req, url);
      case "/api/reviews": return await reviewsRoute(req);
      case "/api/notifications": return await notificationsRoute(req);
      case "/api/addresses": return await addressesRoute(req);
      case "/api/admin": return await adminRoute(req);
      default: return fail("المسار غير موجود", 404);
    }
  } catch (e) {
    console.error("anqah-api", route, e);
    // Keep SQL, credentials, table names and stack details in server logs only.
    return fail("تعذر إكمال الطلب حالياً بسبب مشكلة مؤقتة في الخادم. أعد المحاولة بعد قليل.", 500);
  }
});

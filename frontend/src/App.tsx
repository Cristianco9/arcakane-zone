import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { lazy, Suspense } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { routes } from "./app/routes";
import { AdminLoginPage } from "./features/admin/pages/AdminLoginPage";
import { AnimatedRoutes } from "./app/AnimatedRoutes";
import { LoadingFallback } from "./app/LoadingFallback";
import { PageLayout } from "./components/layout/PageLayout";
import { AuthProvider } from "./features/auth/AuthContext";
import { CartProvider } from "./features/cart";
import { PreferencesProvider } from "./features/preferences";

import { ThemeProvider } from "./features/theme/ThemeContext";
import { WishlistProvider } from "./features/wishlist/WishlistContext";

const AdminUsersPage = lazy(() => import("./features/admin/pages/AdminUsersPage").then(m => ({ default: m.AdminUsersPage })));
const AdminRolesPage = lazy(() => import("./features/admin/pages/AdminRolesPage").then(m => ({ default: m.AdminRolesPage })));
const AdminActivityPage = lazy(() => import("./features/admin/pages/AdminActivityPage").then(m => ({ default: m.AdminActivityPage })));
const AdminSupportPage = lazy(() => import("./features/admin/pages/AdminSupportPage").then(m => ({ default: m.AdminSupportPage })));
const AdminLayout = lazy(() =>
  import("./features/admin/layout/AdminLayout").then((m) => ({ default: m.AdminLayout })),
);
const AdminDashboardPage = lazy(() =>
  import("./features/admin/pages/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminVentasPage = lazy(() =>
  import("./features/admin/pages/AdminVentasPage").then((m) => ({ default: m.AdminVentasPage })),
);
const AdminPedidosPage = lazy(() =>
  import("./features/admin/pages/AdminPedidosPage").then(m => ({ default: m.AdminPedidosPage })),
);
const AdminInventarioPage = lazy(() =>
  import("./features/admin/pages/AdminInventarioPage").then((m) => ({ default: m.AdminInventarioPage })),
);
const AdminVideojuegosPage = lazy(() =>
  import("./features/admin/pages/AdminVideojuegosPage").then((m) => ({ default: m.AdminVideojuegosPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 60_000, refetchOnWindowFocus: false },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <AuthProvider>
            <WishlistProvider>
              <HashRouter>
                <Suspense fallback={<LoadingFallback />}>
                  <Routes>
                    <Route path={routes.adminLogin} element={<AdminLoginPage />} />
                    <Route path="/admin/*" element={<AdminLayout />}>
                      <Route index element={<AdminDashboardPage />} />
                      <Route path="usuarios" element={<AdminUsersPage />} />
                      <Route path="roles" element={<AdminRolesPage />} />
                      <Route path="actividad" element={<AdminActivityPage />} />
                      <Route path="soporte" element={<AdminSupportPage />} />
                      <Route path="ventas" element={<AdminVentasPage />} />
                      <Route path="pedidos" element={<AdminPedidosPage />} />
                      <Route path="inventario" element={<AdminInventarioPage />} />
                      <Route path="videojuegos" element={<AdminVideojuegosPage />} />
                    </Route>
                    <Route
                      path="*"
                      element={
                        <PreferencesProvider>
                          <CartProvider>
                            <PageLayout>
                              <AnimatedRoutes />
                            </PageLayout>
                          </CartProvider>
                        </PreferencesProvider>
                      }
                    />
                  </Routes>
                </Suspense>
              </HashRouter>
            </WishlistProvider>
          </AuthProvider>
        </ThemeProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}

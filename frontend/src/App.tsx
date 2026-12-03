
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";

import { LoadingFallback } from "./app/LoadingFallback";
import { NotFoundPage } from "./app/NotFoundPage";
import { routes } from "./app/routes";
import { PageLayout } from "./components/layout/PageLayout";

import { accountPaths } from "./features/account/paths";
import { AuthProvider } from "./features/auth/AuthContext";
import { CartProvider } from "./features/cart";

// Catalog pages
const HomePage = lazy(() =>
  import("./features/catalog/pages/HomePage").then((module) => ({
    default: module.HomePage,
  })),
);

const ProductsPage = lazy(() =>
  import("./features/catalog/pages/ProductsPage").then((module) => ({
    default: module.ProductsPage,
  })),
);

const CatalogPage = lazy(() =>
  import("./features/catalog/pages/CatalogPage").then((module) => ({
    default: module.CatalogPage,
  })),
);

const ProductDetailPage = lazy(() =>
  import("./features/catalog/pages/ProductDetailPage").then((module) => ({
    default: module.ProductDetailPage,
  })),
);

// Account pages
const ChangePasswordPage = lazy(() =>
  import("./features/account/pages/ChangePasswordPage").then((module) => ({
    default: module.ChangePasswordPage,
  })),
);

// Authentication pages
const ResetPasswordPage = lazy(() =>
  import("./features/auth/pages/ResetPasswordPage").then((module) => ({
    default: module.ResetPasswordPage,
  })),
);

const LoginPage = lazy(() =>
  import("./features/auth/pages/LoginPage").then((module) => ({
    default: module.LoginPage,
  })),
);

const RegistroPage = lazy(() =>
  import("./features/auth/pages/RegistroPage").then((module) => ({
    default: module.RegistroPage,
  })),
);

const PerfilPage = lazy(() =>
  import("./features/auth/pages/PerfilPage").then((module) => ({
    default: module.PerfilPage,
  })),
);

// Cart pages
const CarritoPage = lazy(() =>
  import("./features/cart/pages/CarritoPage").then((module) => ({
    default: module.CarritoPage,
  })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CartProvider>
          <HashRouter>
            <PageLayout>
              <Suspense fallback={<LoadingFallback />}>
                <Routes>
                  {/* Catalog */}
                  <Route path={routes.home} element={<HomePage />} />
                  <Route path={routes.products} element={<ProductsPage />} />
                  <Route path={routes.catalog} element={<CatalogPage />} />
                  <Route
                    path={`${routes.products}/:productId`}
                    element={<ProductDetailPage />}
                  />

                  {/* Authentication */}
                  <Route path={routes.login} element={<LoginPage />} />
                  <Route
                    path={routes.registro}
                    element={<RegistroPage />}
                  />
                  <Route path={routes.perfil} element={<PerfilPage />} />
                  <Route
                    path={routes.resetPassword}
                    element={<ResetPasswordPage />}
                  />

                  {/* Account */}
                  <Route
                    path={accountPaths.changePassword}
                    element={<ChangePasswordPage />}
                  />

                  {/* Cart */}
                  <Route path={routes.cart} element={<CarritoPage />} />

                  {/* Fallback */}
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </PageLayout>
          </HashRouter>
        </CartProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
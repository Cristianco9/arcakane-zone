import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { LoadingFallback } from "./app/LoadingFallback";
import { NotFoundPage } from "./app/NotFoundPage";
import { RegistroPage } from '@/features/auth/pages/RegistroPage';
import { routes } from "./app/routes";
import { PageLayout } from "./components/layout/PageLayout";
<<<<<<< HEAD
import { accountPaths } from "./features/account/paths";
=======
import { CartProvider } from "./features/cart";
>>>>>>> upstream/main

const HomePage = lazy(() =>
  import("./features/catalog/pages/HomePage").then((module) => ({ default: module.HomePage })),
);
const ProductsPage = lazy(() =>
  import("./features/catalog/pages/ProductsPage").then((module) => ({ default: module.ProductsPage })),
);
const CatalogPage = lazy(() =>
  import("./features/catalog/pages/CatalogPage").then((module) => ({ default: module.CatalogPage })),
);
const ProductDetailPage = lazy(() =>
  import("./features/catalog/pages/ProductDetailPage").then((module) => ({ default: module.ProductDetailPage })),
);
<<<<<<< HEAD
const ChangePasswordPage = lazy(() =>
  import("./features/account/pages/ChangePasswordPage").then((module) => ({
    default: module.ChangePasswordPage,
  })),
);


export function App() {
  return (
    <HashRouter>
      <PageLayout>
        <Suspense fallback={<LoadingFallback />}>
          <Routes>
            <Route path={routes.home} element={<HomePage />} />
            <Route path={routes.products} element={<ProductsPage />} />
            <Route path={routes.catalog} element={<CatalogPage />} />
            <Route path={`${routes.products}/:productId`} element={<ProductDetailPage />} />
            <Route path="*" element={<NotFoundPage />} />
            <Route path={accountPaths.changePassword} element={<ChangePasswordPage />} />
          </Routes>
        </Suspense>
      </PageLayout>
    </HashRouter>
=======
const ResetPasswordPage = lazy(() =>
  import("./features/auth/pages/ResetPasswordPage").then((module) => ({ default: module.ResetPasswordPage })),
);
const LoginPage = lazy(() =>
  import("./features/auth/pages/LoginPage").then((module) => ({ default: module.LoginPage })),
);
const CarritoPage = lazy(() =>
  import("./features/cart/pages/CarritoPage").then((module) => ({ default: module.CarritoPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 60_000, refetchOnWindowFocus: false },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <CartProvider>
        <HashRouter>
          <PageLayout>
            <Suspense fallback={<LoadingFallback />}>
              <Routes>
                <Route path={routes.home} element={<HomePage />} />
                <Route path={routes.products} element={<ProductsPage />} />
                <Route path={routes.catalog} element={<CatalogPage />} />
                <Route
                  path={`${routes.products}/:productId`}
                  element={<ProductDetailPage />}
                />
                <Route path={routes.resetPassword} element={<ResetPasswordPage />} />
                <Route path={routes.registro} element={<RegistroPage />} />
                <Route path={routes.login} element={<LoginPage />} />
                <Route path={routes.cart} element={<CarritoPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </PageLayout>
        </HashRouter>
      </CartProvider>
    </QueryClientProvider>
>>>>>>> upstream/main
  );
}
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { lazy, Suspense } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { LoadingFallback } from "./LoadingFallback";
import { NotFoundPage } from "./NotFoundPage";
import { routes } from "./routes";
import { RegistroPage } from "../features/auth/pages/RegistroPage";
import { pageVariants } from "../lib/motion";

const HomePage = lazy(() =>
  import("../features/catalog/pages/HomePage").then((module) => ({ default: module.HomePage })),
);
const ProductsPage = lazy(() =>
  import("../features/catalog/pages/ProductsPage").then((module) => ({ default: module.ProductsPage })),
);
const CatalogPage = lazy(() =>
  import("../features/catalog/pages/CatalogPage").then((module) => ({ default: module.CatalogPage })),
);
const ProductDetailPage = lazy(() =>
  import("../features/catalog/pages/ProductDetailPage").then((module) => ({
    default: module.ProductDetailPage,
  })),
);
const ResetPasswordPage = lazy(() =>
  import("../features/auth/pages/ResetPasswordPage").then((module) => ({
    default: module.ResetPasswordPage,
  })),
);
const LoginPage = lazy(() =>
  import("../features/auth/pages/LoginPage").then((module) => ({ default: module.LoginPage })),
);
const PerfilPage = lazy(() =>
  import("../features/auth/pages/PerfilPage").then((module) => ({ default: module.PerfilPage })),
);
const CarritoPage = lazy(() =>
  import("../features/cart/pages/CarritoPage").then((module) => ({ default: module.CarritoPage })),
);
const OrdersPage = lazy(() =>
  import("../features/orders/pages/OrdersPage").then((module) => ({ default: module.OrdersPage })),
);
const OrderDetailPage = lazy(() =>
  import("../features/orders/pages/OrderDetailPage").then((module) => ({
    default: module.OrderDetailPage,
  })),
);

function PageTransition({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  if (reduce) return <>{children}</>;
  return (
    <motion.div variants={pageVariants} initial="initial" animate="animate" exit="exit">
      {children}
    </motion.div>
  );
}

function AppRouteElements() {
  return [
    <Route key="home" path={routes.home} element={<PageTransition><HomePage /></PageTransition>} />,
    <Route key="products" path={routes.products} element={<PageTransition><ProductsPage /></PageTransition>} />,
    <Route key="catalog" path={routes.catalog} element={<PageTransition><CatalogPage /></PageTransition>} />,
    <Route
      key="product-detail"
      path={`${routes.products}/:id`}
      element={<PageTransition><ProductDetailPage /></PageTransition>}
    />,
    <Route key="reset-password" path={routes.resetPassword} element={<PageTransition><ResetPasswordPage /></PageTransition>} />,
    <Route key="registro" path={routes.registro} element={<PageTransition><RegistroPage /></PageTransition>} />,
    <Route key="perfil" path={routes.perfil} element={<PageTransition><PerfilPage /></PageTransition>} />,
    <Route key="login" path={routes.login} element={<PageTransition><LoginPage /></PageTransition>} />,
    <Route key="cart" path={routes.cart} element={<PageTransition><CarritoPage /></PageTransition>} />,
    <Route key="orders" path={routes.orders} element={<PageTransition><OrdersPage /></PageTransition>} />,
    <Route key="order-detail" path={`${routes.orders}/:id`} element={<PageTransition><OrderDetailPage /></PageTransition>} />,
    <Route key="not-found" path="*" element={<PageTransition><NotFoundPage /></PageTransition>} />,
  ];
}

export function AnimatedRoutes() {
  const location = useLocation();
  const reduce = useReducedMotion();

  return (
    <Suspense fallback={<LoadingFallback />}>
      {reduce ? (
        <Routes location={location}>{AppRouteElements()}</Routes>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <Routes location={location} key={location.pathname}>
            {AppRouteElements()}
          </Routes>
        </AnimatePresence>
      )}
    </Suspense>
  );
}
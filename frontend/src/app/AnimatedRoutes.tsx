import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { lazy, Suspense } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { LoadingFallback } from "./LoadingFallback";
import { NotFoundPage } from "./NotFoundPage";
import { routes } from "./routes";
import { CuentaLayout } from "../features/auth/layout/CuentaLayout";
import { RegistroPage } from "../features/auth/pages/RegistroPage";
import { RequireAuth } from "../features/auth/RequireAuth";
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
const UpcomingReleasesPage = lazy(() =>
  import("../features/releases/pages/UpcomingReleasesPage").then((module) => ({
    default: module.UpcomingReleasesPage,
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
const CambiarPasswordPage = lazy(() =>
  import("../features/auth/pages/CambiarPasswordPage").then((module) => ({
    default: module.CambiarPasswordPage,
  })),
);
const PedidosPage = lazy(() =>
  import("../features/orders/pages/PedidosPage").then((module) => ({
    default: module.PedidosPage,
  })),
);
const CheckoutPage = lazy(() =>
  import("../features/cart/pages/CheckoutPage").then((module) => ({ default: module.CheckoutPage })),
);

const CarritoPage = lazy(() =>
  import("../features/cart/pages/CarritoPage").then((module) => ({ default: module.CarritoPage })),
);

const WishlistPage = lazy(() =>
  import("../features/wishlist/pages/WishlistPage").then((module) => ({
    default: module.WishlistPage,
  })),
);
const HelpCenterPage = lazy(() =>
  import("../features/help/pages/HelpCenterPage").then((module) => ({
    default: module.HelpCenterPage,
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
  return (
    <>
      <Route path={routes.home} element={<PageTransition><HomePage /></PageTransition>} />
      <Route path={routes.products} element={<PageTransition><ProductsPage /></PageTransition>} />
      <Route path={routes.catalog} element={<PageTransition><CatalogPage /></PageTransition>} />
      <Route
        path={`${routes.products}/:id`}
        element={<PageTransition><ProductDetailPage /></PageTransition>}
      />
      <Route path={routes.upcoming} element={<PageTransition><UpcomingReleasesPage /></PageTransition>} />
      <Route path={routes.resetPassword} element={<PageTransition><ResetPasswordPage /></PageTransition>} />
      <Route path={routes.help} element={<PageTransition><HelpCenterPage /></PageTransition>} />
      <Route path={routes.wishlist} element={<PageTransition><WishlistPage /></PageTransition>} />
      <Route path={routes.registro} element={<PageTransition><RegistroPage /></PageTransition>} />
      <Route path={routes.login} element={<PageTransition><LoginPage /></PageTransition>} />
      <Route element={<RequireAuth />}>
        <Route element={<CuentaLayout />}>
          <Route path={routes.perfil} element={<PageTransition><PerfilPage /></PageTransition>} />
          <Route path={routes.pedidos} element={<PageTransition><PedidosPage /></PageTransition>} />
          <Route
            path={routes.cambiarContrasena}
            element={<PageTransition><CambiarPasswordPage /></PageTransition>}
          />
        </Route>
        <Route path={routes.cart} element={<PageTransition><CarritoPage /></PageTransition>} />
        <Route path={routes.checkout} element={<PageTransition><CheckoutPage /></PageTransition>} />
      </Route>
      <Route path="*" element={<PageTransition><NotFoundPage /></PageTransition>} />
    </>
  );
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
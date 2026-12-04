import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { HashRouter } from "react-router-dom";
import { AnimatedRoutes } from "./app/AnimatedRoutes";
import { PageLayout } from "./components/layout/PageLayout";
import { AuthProvider } from "./features/auth/AuthContext";
import { CartProvider } from "./features/cart";
import { ThemeProvider } from "./features/theme/ThemeContext";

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
            <CartProvider>
              <HashRouter>
                <PageLayout>
                  <AnimatedRoutes />
                </PageLayout>
              </HashRouter>
            </CartProvider>
          </AuthProvider>
        </ThemeProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderResult } from "@testing-library/react";
import type { ComponentProps, ReactElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { AuthProvider } from "../features/auth/AuthContext";
import { CartProvider } from "../features/cart";
import { PreferencesProvider } from "../features/preferences";
import { ThemeProvider } from "../features/theme/ThemeContext";
import { WishlistProvider } from "../features/wishlist/WishlistContext";

type InitialEntries = ComponentProps<typeof MemoryRouter>["initialEntries"];

export function renderHome(
  ui: ReactElement,
  initialEntries: InitialEntries = ["/"],
export function renderHome(
  ui: ReactElement,
  initialEntries: string[] = ["/"],
): RenderResult {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <PreferencesProvider>
            <CartProvider>
              <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
            </CartProvider>
          </PreferencesProvider>
          <CartProvider>
            <WishlistProvider>
              <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
            </WishlistProvider>
            <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
          </CartProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

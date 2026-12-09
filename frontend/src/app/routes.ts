export const filterParams = {
  query: "q",
  category: "categoria",
  platform: "plataforma",
} as const;

export function buildProductsUrl(
  filters: { query?: string; category?: string; platform?: string } = {},
): string {
  const params = new URLSearchParams();
  if (filters.query) params.set(filterParams.query, filters.query);
  if (filters.category) params.set(filterParams.category, filters.category);
  if (filters.platform) params.set(filterParams.platform, filters.platform);
  const search = params.toString();
  return search ? `${routes.products}?${search}` : routes.products;
}

export function buildCatalogUrl(category?: string): string {
  return category
    ? `${routes.catalog}?categoria=${encodeURIComponent(category)}`
    : routes.catalog;
}

export function buildResetPasswordUrl(uid: string, token: string): string {
  return `/restablecer/${encodeURIComponent(uid)}/${encodeURIComponent(token)}`;
}

export const routes = {
  home: "/",
  products: "/productos",
  catalog: "/catalogo",
  productDetail: (productId: string) => `/productos/${encodeURIComponent(productId)}`,
  cart: "/carrito",
  wishlist: "/favoritos",
  help: "/ayuda",
  checkout: "/checkout",
  login: "/iniciar-sesion",
  registro: "/registro",
  perfil: "/perfil",
  pedidos: "/pedidos",
  orders: "/pedidos",
  orderDetail: (orderId: string | number) => `/pedidos/${encodeURIComponent(String(orderId))}`,
  cambiarContrasena: "/cambiar-contrasena",
  resetPassword: "/restablecer/:uid/:token",
  forgotPassword: "/recuperar-contrasena",
  upcoming: "/proximos-lanzamientos",
  admin: "/admin",
  adminLogin: "/admin/login",
  adminDashboard: "/admin",
  adminUsers: "/admin/usuarios",
  adminRoles: "/admin/roles",
  adminActivity: "/admin/actividad",
  adminSupport: "/admin/soporte",
  adminVentas: "/admin/ventas",
  adminPedidos: "/admin/pedidos",
  adminInventario: "/admin/inventario",
  adminVideojuegos: "/admin/videojuegos",
} as const;
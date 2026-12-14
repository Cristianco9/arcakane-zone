import { routes } from "../../app/routes";

export type HelpCategoryId =
  | "cuenta"
  | "catalogo"
  | "carrito"
  | "pedidos"
  | "seguridad"
  | "general";

export interface HelpCategory {
  readonly id: HelpCategoryId;
  readonly label: string;
  readonly description: string;
}

export interface HelpLink {
  readonly label: string;
  readonly to: string;
}

export interface HelpQuestion {
  readonly id: string;
  readonly category: HelpCategoryId;
  readonly question: string;
  readonly answer: string;
  /** Sinónimos que ayudan a encontrar la pregunta sin cambiar el texto visible. */
  readonly keywords?: readonly string[];
  readonly links?: readonly HelpLink[];
}

export const HELP_CATEGORIES: readonly HelpCategory[] = [
  {
    id: "cuenta",
    label: "Cuenta y acceso",
    description: "Registro, inicio de sesión y datos de tu perfil.",
  },
  {
    id: "catalogo",
    label: "Catálogo y disponibilidad",
    description: "Búsqueda, filtros, plataformas y stock de los juegos.",
  },
  {
    id: "carrito",
    label: "Carrito de compras",
    description: "Cómo agregar juegos, ajustar cantidades y revisar totales.",
  },
  {
    id: "pedidos",
    label: "Pedidos y confirmaciones",
    description: "Qué ocurre al continuar desde el carrito hacia el pago.",
  },
  {
    id: "seguridad",
    label: "Seguridad y privacidad",
    description: "Sesión, contraseña y páginas que requieren acceso.",
  },
  {
    id: "general",
    label: "Uso general de Arkane Zone",
    description: "Tema visual, dispositivos y funcionamiento de esta ayuda.",
  },
];

export const HELP_QUESTIONS: readonly HelpQuestion[] = [
  {
    id: "crear-cuenta",
    category: "cuenta",
    question: "¿Cómo creo una cuenta?",
    answer:
      "Abre la página de registro y completa tu nombre, apellido, usuario, correo y una contraseña de al menos 8 caracteres. El teléfono es opcional. Al terminar, la sesión se inicia automáticamente y te llevamos a tu perfil.",
    keywords: ["registro", "registrarme", "nueva cuenta", "crear usuario"],
    links: [
      { label: "Crear una cuenta", to: routes.registro },
      { label: "Ir a iniciar sesión", to: routes.login },
    ],
  },
  {
    id: "iniciar-sesion",
    category: "cuenta",
    question: "¿Cómo inicio sesión?",
    answer:
      "Usa tu nombre de usuario o correo y tu contraseña en la página de inicio de sesión. Si venías de una página que requiere sesión, vuelves a ella después de entrar.",
    keywords: ["entrar", "acceder", "login", "usuario", "correo"],
    links: [{ label: "Iniciar sesión", to: routes.login }],
  },
  {
    id: "ver-perfil",
    category: "cuenta",
    question: "¿Qué puedo consultar en mi perfil?",
    answer:
      "Tu nombre, nombre de usuario, correo y los roles asociados a tu cuenta. Desde allí también puedes cerrar la sesión.",
    keywords: ["datos personales", "mi cuenta", "perfil"],
    links: [{ label: "Ver mi perfil", to: routes.perfil }],
  },
  {
    id: "cerrar-sesion",
    category: "cuenta",
    question: "¿Cómo cierro sesión?",
    answer:
      "Entra a tu perfil y usa el botón Cerrar sesión. La sesión se elimina de este navegador y el carrito deja de mostrarse hasta que vuelvas a entrar.",
    keywords: ["salir", "logout", "desconectar"],
    links: [{ label: "Ir a mi perfil", to: routes.perfil }],
  },
  {
    id: "cuenta-necesaria",
    category: "cuenta",
    question: "¿Necesito una cuenta para navegar por la tienda?",
    answer:
      "No. Puedes explorar el inicio, los productos, el catálogo y las fichas de cada juego sin iniciar sesión. Para usar el carrito y el perfil sí necesitas una cuenta.",
    keywords: ["invitado", "sin cuenta", "registro obligatorio"],
    links: [
      { label: "Explorar el catálogo", to: routes.catalog },
      { label: "Iniciar sesión", to: routes.login },
    ],
  },

  {
    id: "buscar-juego",
    category: "catalogo",
    question: "¿Cómo busco un juego?",
    answer:
      "Escribe el título o una palabra clave en el buscador del encabezado y presiona Enter. Se abrirá el catálogo con los resultados. También puedes iniciar la búsqueda desde la página de catálogo.",
    keywords: ["buscar", "buscador", "encontrar", "título"],
    links: [{ label: "Ir al catálogo", to: routes.catalog }],
  },
  {
    id: "filtros-catalogo",
    category: "catalogo",
    question: "¿Qué filtros puedo aplicar en el catálogo?",
    answer:
      "Puedes filtrar por categoría, género y plataforma, además de cambiar el orden de los resultados. Los filtros se combinan y puedes limpiarlos para volver a ver todo el catálogo.",
    keywords: ["filtro", "categoría", "género", "plataforma", "ordenar"],
    links: [{ label: "Probar los filtros", to: routes.catalog }],
  },
  {
    id: "informacion-ficha",
    category: "catalogo",
    question: "¿Qué información encuentro en la ficha de un juego?",
    answer:
      "La portada, la descripción, sus categorías y géneros, las plataformas disponibles, el precio y el stock de cada oferta. Elige una plataforma para ver el precio y la disponibilidad correspondientes.",
    keywords: ["detalle", "producto", "ficha", "descripción", "precio"],
    links: [{ label: "Ver productos", to: routes.products }],
  },
  {
    id: "disponibilidad-juego",
    category: "catalogo",
    question: "¿Cómo sé si un juego tiene stock?",
    answer:
      "La ficha muestra las unidades disponibles de cada oferta. Si una plataforma no tiene stock, no permite agregarla al carrito. La disponibilidad puede cambiar, así que el carrito vuelve a validarla.",
    keywords: ["stock", "disponible", "agotado", "unidades"],
    links: [{ label: "Consultar el catálogo", to: routes.catalog }],
  },
  {
    id: "precios-plataforma",
    category: "catalogo",
    question: "¿Por qué un juego tiene varios precios?",
    answer:
      "Cada plataforma puede tener su propia oferta, con precio y stock independientes. Al seleccionar una plataforma en la ficha se actualizan el precio y la disponibilidad que verás.",
    keywords: ["precio", "oferta", "edición", "plataforma"],
    links: [{ label: "Ver productos", to: routes.products }],
  },

  {
    id: "agregar-carrito",
    category: "carrito",
    question: "¿Cómo agrego un juego al carrito?",
    answer:
      "Desde el catálogo o la ficha del juego elige la plataforma y usa Agregar al carrito. Para completar la operación necesitas iniciar sesión.",
    keywords: ["agregar", "añadir", "comprar", "carrito"],
    links: [
      { label: "Explorar juegos", to: routes.catalog },
      { label: "Iniciar sesión", to: routes.login },
    ],
  },
  {
    id: "ver-carrito",
    category: "carrito",
    question: "¿Dónde consulto mi carrito?",
    answer:
      "En el ícono del carrito del encabezado o en la página del carrito. Allí ves cada juego, la plataforma, la cantidad, el precio unitario y el total.",
    keywords: ["carrito", "compras", "total", "contador"],
    links: [{ label: "Abrir mi carrito", to: routes.cart }],
  },
  {
    id: "cambiar-cantidad",
    category: "carrito",
    question: "¿Puedo cambiar la cantidad de un juego?",
    answer:
      "Sí, con los botones − y + de cada línea. No puedes superar el stock disponible ni bajar de una unidad; para dejar de llevar un juego, usa Quitar.",
    keywords: ["cantidad", "unidades", "más", "menos", "stock"],
    links: [{ label: "Revisar mi carrito", to: routes.cart }],
  },
  {
    id: "eliminar-del-carrito",
    category: "carrito",
    question: "¿Cómo elimino un juego del carrito?",
    answer:
      "Usa el botón Quitar en la línea del juego. El carrito y el contador del encabezado se actualizan; si la operación falla, la línea se restaura y verás un mensaje.",
    keywords: ["quitar", "eliminar", "borrar", "sacar"],
    links: [{ label: "Ir al carrito", to: routes.cart }],
  },
  {
    id: "carrito-vacio",
    category: "carrito",
    question: "¿Por qué mi carrito aparece vacío?",
    answer:
      "Puede que no hayas agregado juegos o que tu sesión se haya cerrado. El carrito está asociado a tu cuenta: inicia sesión de nuevo para consultarlo.",
    keywords: ["vacío", "sin productos", "sesión", "empezar"],
    links: [
      { label: "Agregar juegos", to: routes.catalog },
      { label: "Iniciar sesión", to: routes.login },
    ],
  },
  {
    id: "totales-carrito",
    category: "carrito",
    question: "¿Cómo se calculan los totales?",
    answer:
      "El servidor calcula el subtotal, los impuestos y el total del carrito. La tienda muestra esos importes en pesos colombianos con dos decimales, sin recalcularlos en el navegador.",
    keywords: ["subtotal", "impuestos", "total", "precio", "pesos"],
    links: [{ label: "Ver el resumen", to: routes.cart }],
  },
  {
    id: "advertencias-carrito",
    category: "carrito",
    question: "¿Qué significan los avisos del carrito?",
    answer:
      "Indican que un juego cambió de precio, perdió disponibilidad o ya no tiene el stock solicitado. Revisa el aviso y ajusta la cantidad o quita el producto antes de continuar.",
    keywords: ["advertencia", "aviso", "precio", "disponibilidad", "stock"],
    links: [{ label: "Revisar avisos", to: routes.cart }],
  },
  {
    id: "limite-stock",
    category: "carrito",
    question: "¿Por qué no puedo aumentar más la cantidad?",
    answer:
      "Alcanzaste el máximo de unidades disponibles para esa oferta. El botón + se deshabilita y el carrito muestra el stock disponible.",
    keywords: ["máximo", "límite", "stock", "cantidad"],
    links: [{ label: "Ver mi carrito", to: routes.cart }],
  },

  {
    id: "crear-pedido",
    category: "pedidos",
    question: "¿Cómo se crea un pedido?",
    answer:
      "El carrito incluye el botón Crear pedido y pagar, que lleva a la etapa de checkout. En esta versión el pago en línea y la generación de pedidos todavía no están habilitados, así que no se realiza ningún cobro.",
    keywords: ["pedido", "checkout", "pagar", "comprar", "orden"],
    links: [{ label: "Ir al carrito", to: routes.cart }],
  },
  {
    id: "confirmacion-compra",
    category: "pedidos",
    question: "¿Recibiré un correo con la confirmación de mi compra?",
    answer:
      "No. En esta versión no se generan pedidos ni se envían correos de confirmación de compra, porque el checkout todavía no está habilitado.",
    keywords: ["correo", "confirmación", "email", "compra"],
  },
  {
    id: "historial-pedidos",
    category: "pedidos",
    question: "¿Dónde consulto mis pedidos?",
    answer:
      "La tienda todavía no incluye una sección de historial de pedidos para clientes. El módulo de ventas del panel administrativo es interno y no muestra tus compras.",
    keywords: ["historial", "pedidos", "compras", "seguimiento"],
  },
  {
    id: "medios-pago",
    category: "pedidos",
    question: "¿Qué medios de pago puedo usar?",
    answer:
      "El pago en línea no está habilitado en esta versión. La tienda no solicita datos de tarjeta en el carrito ni en la ficha de los juegos.",
    keywords: ["pago", "tarjeta", "efectivo", "medios", "checkout"],
    links: [{ label: "Volver al carrito", to: routes.cart }],
  },

  {
    id: "guardado-sesion",
    category: "seguridad",
    question: "¿Dónde se guarda mi sesión?",
    answer:
      "Mientras tu sesión está activa, el navegador conserva las credenciales de acceso para que la tienda te reconozca. Al cerrar sesión se eliminan de este navegador. Evita dejar la sesión abierta en equipos compartidos.",
    keywords: ["sesión", "navegador", "privacidad", "seguridad"],
    links: [{ label: "Cerrar sesión en mi perfil", to: routes.perfil }],
  },
  {
    id: "paginas-protegidas",
    category: "seguridad",
    question: "¿Qué páginas necesitan sesión?",
    answer:
      "El carrito y el perfil requieren una sesión activa. Si intentas abrirlos sin iniciar sesión, la tienda te lleva al inicio de sesión. El panel administrativo es independiente y está restringido al personal autorizado.",
    keywords: ["protegida", "sesión", "permisos", "admin"],
    links: [
      { label: "Ir al carrito", to: routes.cart },
      { label: "Ir a mi perfil", to: routes.perfil },
    ],
  },
  {
    id: "manejo-contrasena",
    category: "seguridad",
    question: "¿Cómo se maneja mi contraseña?",
    answer:
      "La contraseña se usa solo para iniciar sesión y no se muestra en tu perfil ni se guarda en el navegador. Los enlaces de restablecimiento son personales, vencen y solo pueden usarse una vez.",
    keywords: ["contraseña", "clave", "privacidad", "seguridad"],
    links: [{ label: "Iniciar sesión", to: routes.login }],
  },
  {
    id: "enlace-restablecimiento",
    category: "seguridad",
    question: "¿Qué hago si un enlace de restablecimiento no funciona?",
    answer:
      "Puede haber vencido o haberse usado antes. Solicita un nuevo enlace desde el inicio de sesión y revisa la carpeta de correo no deseado.",
    keywords: ["restablecer", "contraseña", "enlace", "correo", "vencido"],
    links: [{ label: "Ir a iniciar sesión", to: routes.login }],
  },

  {
    id: "cambiar-tema",
    category: "general",
    question: "¿Cómo cambio entre tema claro y oscuro?",
    answer:
      "Usa el botón de sol o luna en el encabezado. La preferencia se guarda en tu navegador y se mantiene en las siguientes visitas.",
    keywords: ["tema", "claro", "oscuro", "modo", "apariencia"],
  },
  {
    id: "dispositivos",
    category: "general",
    question: "¿La página funciona en el celular?",
    answer:
      "Sí. El diseño se adapta a escritorio, tablet y móvil, y el menú del encabezado se convierte en un botón para abrir la navegación.",
    keywords: ["móvil", "celular", "tablet", "responsive", "menú"],
  },
  {
    id: "buscar-en-ayuda",
    category: "general",
    question: "¿Cómo encuentro una respuesta en esta página?",
    answer:
      "Escribe una palabra en el buscador y, si quieres, elige una categoría. La búsqueda revisa preguntas, respuestas y palabras clave. Usa Limpiar filtros para empezar de nuevo.",
    keywords: ["ayuda", "buscar", "filtrar", "preguntas frecuentes"],
  },
  {
    id: "soporte-desde-ayuda",
    category: "general",
    question: "¿Puedo enviar una solicitud de soporte desde aquí?",
    answer:
      "No. Esta página es informativa y no incluye formulario de contacto ni envío de tickets en esta versión.",
    keywords: ["soporte", "contacto", "ticket", "formulario", "ayuda"],
  },
  {
    id: "privacidad-busqueda",
    category: "general",
    question: "¿La búsqueda de ayuda envía mis datos?",
    answer:
      "No. La búsqueda y los filtros se ejecutan en tu navegador sobre el contenido local de la página; no se envían al servidor.",
    keywords: ["privacidad", "datos", "búsqueda", "servidor"],
  },
];

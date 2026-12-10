import type { UsuarioSesion } from "../types";

type AvatarUser = Pick<
  UsuarioSesion,
  "first_name" | "last_name" | "username" | "foto"
>;

interface AvatarProps {
  user: AvatarUser | null;
  size?: "sm" | "md" | "xl";
  className?: string;
}

const TAMANOS: Record<NonNullable<AvatarProps["size"]>, string> = {
  sm: "h-8 w-8 text-[11px]",
  md: "h-16 w-16 text-lg",
  xl: "h-24 w-24 text-2xl sm:h-28 sm:w-28 sm:text-3xl",
};

function inicialesDe(user: AvatarUser | null): string {
  if (!user) {
    return "AZ";
  }
  const partes = [user.first_name, user.last_name]
    .map((parte) => parte.trim())
    .filter(Boolean);
  if (partes.length > 0) {
    return partes
      .map((parte) => parte.charAt(0))
      .join("")
      .slice(0, 2)
      .toUpperCase();
  }
  return user.username.slice(0, 2).toUpperCase();
}

/**
 * Avatar reutilizable del usuario. Usa la foto del perfil cuando existe y,
 * en caso contrario, muestra las iniciales como alternativa accesible.
 */
export function Avatar({ user, size = "md", className = "" }: AvatarProps) {
  const nombre = [user?.first_name, user?.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  const etiqueta = user
    ? `Foto de perfil de ${nombre || user.username}`
    : "Foto de perfil";

  const base = [
    "flex shrink-0 items-center justify-center overflow-hidden rounded-full",
    "bg-ink-800 font-semibold text-brand-200 ring-2 ring-brand-500/30",
    TAMANOS[size],
    className,
  ].join(" ");

  if (user?.foto) {
    // Django puede incluir la dirección interna del proxy en las fotos locales.
    const fotoLocal = user.foto.match(/^(?:https?:\/\/[^/]+)?(\/media\/usuarios\/[^?#]+)/i);
    const foto = fotoLocal?.[1] ?? user.foto;
    return (
      <img
        key={user.foto}
        src={foto}
        alt={etiqueta}
        className={[base, "object-cover"].join(" ")}
      />
    );
  }

  return (
    <span className={base} role="img" aria-label={etiqueta}>
      <span aria-hidden="true">{inicialesDe(user)}</span>
    </span>
  );
}

import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import type { ComponentPropsWithoutRef } from "react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "commerce";
type Size = "sm" | "md" | "lg";

const baseStyles =
  "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition duration-200 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

const variantStyles: Record<Variant, string> = {
  primary:
    "bg-brand-500 text-white shadow-lg shadow-brand-500/25 hover:bg-brand-400 focus-visible:outline-brand-300 active:bg-brand-600",
  secondary:
    "border border-white/15 bg-white/5 text-slate-100 hover:border-brand-300/60 hover:bg-white/10 focus-visible:outline-brand-300 active:bg-white/15",
  ghost:
    "text-slate-300 hover:bg-white/10 hover:text-white focus-visible:outline-brand-300 active:bg-white/15",
  commerce:
    "bg-accent-500 text-white shadow-lg shadow-accent-500/25 hover:bg-accent-400 focus-visible:outline-accent-300 active:bg-accent-600",
};

const sizeStyles: Record<Size, string> = {
  sm: "px-3 py-2 text-sm",
  md: "px-4 py-2.5 text-sm",
  lg: "px-5 py-3 text-base",
};

interface ButtonProps extends Omit<HTMLMotionProps<"button">, "type"> {
  variant?: Variant;
  size?: Size;
  type?: "button" | "submit" | "reset";
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  const reduce = useReducedMotion();
  const tap = reduce || props.disabled ? undefined : { scale: 0.98 };

  return (
    <motion.button
      type={type}
      whileTap={tap}
      className={cn(baseStyles, variantStyles[variant], sizeStyles[size], className)}
      {...props}
    />
  );
}

const MotionLink = motion.create(Link);

type ButtonLinkProps = Omit<ComponentPropsWithoutRef<typeof MotionLink>, "className"> & {
  variant?: Variant;
  size?: Size;
  className?: string;
};

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonLinkProps) {
  const reduce = useReducedMotion();
  const tap = reduce ? undefined : { scale: 0.98 };

  return (
    <MotionLink
      whileTap={tap}
      className={cn(baseStyles, variantStyles[variant], sizeStyles[size], className)}
      {...props}
    />
  );
}
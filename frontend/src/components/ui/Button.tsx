import { motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import type { ComponentPropsWithoutRef } from "react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "commerce";
type Size = "sm" | "md" | "lg";

const baseStyles =
  "inline-flex items-center justify-center gap-2 rounded-xl text-center font-semibold transition duration-200 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:border-divider disabled:bg-disabled disabled:text-disabled-content";

const variantStyles: Record<Variant, string> = {
  primary:
    "bg-primary text-on-primary shadow-sm hover:bg-primary-hover focus-visible:outline-focus active:bg-primary-active",
  secondary:
    "border border-control bg-subtle text-secondary-content hover:border-primary hover:bg-hover focus-visible:outline-focus active:bg-active",
  ghost:
    "text-secondary-content hover:bg-hover hover:text-content focus-visible:outline-focus active:bg-active",
  commerce:
    "bg-accent text-on-accent shadow-sm hover:bg-accent-hover focus-visible:outline-focus active:bg-accent-active",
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
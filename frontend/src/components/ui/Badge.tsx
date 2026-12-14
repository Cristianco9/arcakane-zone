import type { ComponentPropsWithoutRef } from "react";
import { cn } from "../../lib/cn";

type Tone = "neutral" | "brand" | "aqua" | "success" | "warning";

const toneStyles: Record<Tone, string> = {
  neutral: "border-divider bg-subtle text-secondary-content",
  brand: "border-primary bg-primary-tint text-primary",
  aqua: "border-info bg-info-tint text-info",
  success: "border-success bg-success-tint text-success",
  warning: "border-warning bg-warning-tint text-warning",
};

interface BadgeProps extends ComponentPropsWithoutRef<"span"> {
  tone?: Tone;
}

export function Badge({ tone = "neutral", className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider",
        toneStyles[tone],
        className,
      )}
      {...props}
    />
  );
}

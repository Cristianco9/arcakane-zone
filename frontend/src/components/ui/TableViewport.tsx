import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function TableViewport({ label, className, children }: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn("min-w-0 max-w-full overflow-x-auto rounded-lg focus-visible:outline-offset-1", className)}
    >
      {children}
    </div>
  );
}

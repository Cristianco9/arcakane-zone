import { Link } from "react-router-dom";
import { cn } from "../../../lib/cn";

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "brand" | "success" | "warning" | "danger";
  to?: string;
}

const toneClasses: Record<NonNullable<StatCardProps["tone"]>, string> = {
  default: "text-content",
  brand: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

export function StatCard({ label, value, hint, tone = "default", to }: StatCardProps) {
  const className = cn(
    "block rounded-2xl border border-divider bg-surface p-5",
    to &&
      "transition hover:border-primary hover:bg-canvas focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
  );
  const content = (
    <>
      <p className="text-sm text-muted">{label}</p>
      <p className={cn("mt-2 text-3xl font-extrabold", toneClasses[tone])}>{value}</p>
      {hint ? <p className="mt-2 text-xs text-muted">{hint}</p> : null}
    </>
  );

  if (to) {
    return (
      <Link to={to} className={className}>
        {content}
      </Link>
    );
  }
  return <article className={className}>{content}</article>;
}

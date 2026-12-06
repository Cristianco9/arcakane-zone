<<<<<<< HEAD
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
  default: "text-white",
  brand: "text-brand-300",
  success: "text-emerald-300",
  warning: "text-amber-300",
  danger: "text-rose-300",
};

export function StatCard({ label, value, hint, tone = "default", to }: StatCardProps) {
  const className = cn(
    "block rounded-2xl border border-white/10 bg-ink-900/70 p-5",
    to &&
      "transition hover:border-brand-300/60 hover:bg-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300",
  );
  const content = (
    <>
      <p className="text-sm text-slate-400">{label}</p>
      <p className={cn("mt-2 text-3xl font-extrabold", toneClasses[tone])}>{value}</p>
      {hint ? <p className="mt-2 text-xs text-slate-500">{hint}</p> : null}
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
=======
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
  default: "text-white",
  brand: "text-brand-300",
  success: "text-emerald-300",
  warning: "text-amber-300",
  danger: "text-rose-300",
};

export function StatCard({ label, value, hint, tone = "default", to }: StatCardProps) {
  const className = cn(
    "block rounded-2xl border border-white/10 bg-ink-900/70 p-5",
    to &&
      "transition hover:border-brand-300/60 hover:bg-ink-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300",
  );
  const content = (
    <>
      <p className="text-sm text-slate-400">{label}</p>
      <p className={cn("mt-2 text-3xl font-extrabold", toneClasses[tone])}>{value}</p>
      {hint ? <p className="mt-2 text-xs text-slate-500">{hint}</p> : null}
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
>>>>>>> AZ-S3-FE-11-ampliar-dashboard-indicadores-globales-119

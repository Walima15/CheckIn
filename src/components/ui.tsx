import { useEffect, type ReactNode } from "react";
import { cx } from "@/utils/format";

const buttonVariants = {
  primary: "bg-accent text-white shadow-sm hover:brightness-110",
  secondary: "border border-line bg-surface text-ink hover:bg-surface-2",
  ghost: "text-ink hover:bg-surface-2",
};

export function buttonClass(variant: keyof typeof buttonVariants = "primary", className?: string) {
  return cx(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition duration-200",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-bg",
    "disabled:cursor-not-allowed disabled:opacity-50",
    buttonVariants[variant],
    className,
  );
}

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-xs leading-5 text-muted">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "min-h-11 w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-base text-ink outline-none transition placeholder:text-muted/70 focus:border-accent focus:ring-2 focus:ring-accent/25";

export function PageTitle({ title }: { title: string }) {
  useEffect(() => {
    document.title = title === "CheckIn" ? title : `${title} · CheckIn`;
  }, [title]);
  return null;
}

export function PageHeader({
  title,
  eyebrow,
  action,
  children,
}: {
  title: string;
  eyebrow?: string;
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div className="min-w-0">
        {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{eyebrow}</p> : null}
        <h1 className={cx("font-display text-3xl font-bold leading-tight tracking-tight sm:text-4xl", eyebrow && "mt-2")}>{title}</h1>
        {children ? <div className="mt-2 max-w-2xl text-sm leading-6 text-muted sm:text-base">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-6", className)}>{children}</section>;
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <Panel className="px-6 py-10 text-center">
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{body}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </Panel>
  );
}

export function Notice({ tone = "warn", children }: { tone?: "warn" | "good" | "danger"; children: ReactNode }) {
  const tones = {
    warn: "border-warn/30 bg-warn/10",
    good: "border-good/30 bg-good/10",
    danger: "border-danger/30 bg-danger/10 text-danger",
  };
  return <div className={cx("rounded-2xl border px-4 py-3 text-sm leading-6", tones[tone])}>{children}</div>;
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    status === "Valid" || status === "VALID"
      ? "bg-good/15 text-good"
      : status === "Checked In" || status === "CHECKED IN"
        ? "bg-warn/15 text-warn"
        : status === "Used"
          ? "bg-surface-2 text-muted"
          : "bg-surface-2 text-muted";
  return <span className={cx("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold tracking-wide", tone)}>{status}</span>;
}

export function CardSkeleton() {
  return <div className="h-80 animate-pulse rounded-2xl border border-line bg-surface" />;
}

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export function Button({
  variant = "primary",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger";
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:opacity-40 font-sans";
  const v = {
    primary: "btn-primary",
    ghost: "btn-ghost",
    danger: "border border-red-200 bg-red-50 text-[var(--color-danger)] hover:bg-red-100",
  };
  return (
    <button className={`${base} ${v[variant]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Input({
  label,
  hint,
  className = "",
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-[var(--color-text)]">{label}</span>
      <input
        className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-panel)] px-3 py-2.5 font-sans text-[var(--color-text)] outline-none transition placeholder:text-[var(--color-faint)] focus:border-[var(--color-brand)] focus:ring-2 focus:ring-[var(--color-brand-soft)]"
        {...props}
      />
      {hint && <span className="mt-1 block text-xs text-[var(--color-muted)]">{hint}</span>}
    </label>
  );
}

export function Select({
  label,
  hint,
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: string }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-[var(--color-text)]">{label}</span>
      <select className="field-select" {...props}>{children}</select>
      {hint && <span className="mt-1 block text-xs text-[var(--color-muted)]">{hint}</span>}
    </label>
  );
}

export function Panel({
  children,
  className = "",
  glow = false,
}: {
  children: ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return (
    <div className={`panel p-5 ${glow ? "panel-highlight" : ""} ${className}`}>{children}</div>
  );
}

export function SectionTitle({
  kicker,
  title,
  children,
}: {
  kicker?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6">
      {kicker && (
        <p className="text-xs font-semibold text-[var(--color-brand)]">{kicker}</p>
      )}
      <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[var(--color-navy)] sm:text-3xl">
        {title}
      </h1>
      {children && <p className="mt-2 max-w-2xl text-base text-[var(--color-muted)] leading-relaxed">{children}</p>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  className = "",
}: {
  label: string;
  value: string | number;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={`panel-raised p-4 ${className}`}>
      <p className="text-sm font-medium text-[var(--color-muted)]">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--color-navy)]">{value}</p>
      {hint && <p className="mt-1 text-xs text-[var(--color-faint)]">{hint}</p>}
    </div>
  );
}

export function Badge({
  children,
  variant = "default",
}: {
  children: ReactNode;
  variant?: "live" | "default" | "status" | "danger";
}) {
  const styles = {
    live: "border-[#c5d4e3] bg-[var(--color-brand-soft)] text-[var(--color-navy)]",
    default: "border-[var(--color-line)] bg-[var(--color-panel-muted)] text-[var(--color-muted)]",
    status: "border-slate-200 bg-slate-50 text-slate-700",
    danger: "border-red-200 bg-red-50 text-red-800",
  };
  return (
    <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${styles[variant]}`}>
      {children}
    </span>
  );
}

export function HelpSteps({ title = "Quick guide", steps }: { title?: string; steps: { title: string; body: string }[] }) {
  return (
    <div>
      <p className="mb-3 text-sm font-semibold text-[var(--color-navy)]">{title}</p>
      <ol className="space-y-4">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-brand-soft)] text-xs font-bold text-[var(--color-brand)]">
              {i + 1}
            </span>
            <div>
              <p className="text-sm font-semibold text-[var(--color-text)]">{s.title}</p>
              <p className="mt-0.5 text-sm leading-relaxed text-[var(--color-muted)]">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-dashed border-[var(--color-line)] bg-[var(--color-panel-muted)] px-6 py-10 text-center">
      <p className="text-base font-semibold text-[var(--color-navy)]">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--color-muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Tip({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p className={`rounded-lg border border-[var(--color-brand-soft)] bg-[var(--color-brand-soft)] px-3 py-2 text-sm text-[var(--color-navy)] ${className}`}>
      {children}
    </p>
  );
}

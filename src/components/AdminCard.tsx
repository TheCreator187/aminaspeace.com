import type { ReactNode } from "react";
import { Button } from "./ui";

type AdminCardProps = {
  title: string;
  desc?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
};

export function AdminCard({ title, desc, actions, children, className = "", bodyClassName = "" }: AdminCardProps) {
  return (
    <article className={`admin-card panel ${className}`.trim()}>
      <header className="admin-card-head">
        <div className="admin-card-head-main">
          <h3 className="admin-card-title">{title}</h3>
          {desc ? <p className="admin-card-desc">{desc}</p> : null}
        </div>
        {actions ? <div className="admin-card-actions">{actions}</div> : null}
      </header>
      <div className={`admin-card-body ${bodyClassName}`.trim()}>{children}</div>
    </article>
  );
}

export function AdminRefreshButton({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Button type="button" variant="ghost" className="admin-card-refresh" onClick={onClick} disabled={disabled}>
      Refresh
    </Button>
  );
}

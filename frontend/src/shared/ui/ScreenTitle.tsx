import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function ScreenTitle({ title, subtitle, back, action }: { title: string; subtitle?: string; back?: string; action?: ReactNode }) {
  return <header className="screen-title">
    {back && <Link className="screen-icon" to={back} aria-label="Назад">‹</Link>}
    <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {action && <div className="screen-title-action">{action}</div>}
  </header>;
}

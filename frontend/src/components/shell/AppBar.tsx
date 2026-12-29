import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

interface AppBarProps {
  title: React.ReactNode;
  subtitle?: string;
  back?: boolean;
  action?: React.ReactNode;
}

export function AppBar({ title, subtitle, back = true, action }: AppBarProps) {
  const navigate = useNavigate();
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-vp-line bg-vp-bg px-2 py-2">
      {back ? (
        <button
          type="button"
          onClick={() =>
            window.history.state?.idx > 0 ? navigate(-1) : navigate('/', { replace: true })
          }
          aria-label="Go back"
          className="vp-focus flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-vp-ink hover:bg-vp-surface-2"
        >
          <ArrowLeft size={22} strokeWidth={2} aria-hidden="true" />
        </button>
      ) : null}
      <div className={back ? 'min-w-0 flex-1' : 'min-w-0 flex-1 pl-2 py-2'}>
        <h1 className="break-words text-vp-h1 font-bold text-vp-ink">{title}</h1>
        {subtitle ? <p className="text-vp-small text-vp-ink-2">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0 pr-1">{action}</div> : null}
    </header>
  );
}

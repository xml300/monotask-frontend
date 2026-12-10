import { FlaskConical, Server } from 'lucide-react';
import { useApiMode } from '../hooks/useApiMode';
import { cn } from '../lib/utils';

interface ApiModeToggleProps {
  variant?: 'pill' | 'sidebar';
  className?: string;
}

export function ApiModeToggle({ variant = 'pill', className }: ApiModeToggleProps) {
  const { isMock, baseUrl, toggleMode } = useApiMode();

  if (variant === 'sidebar') {
    return (
      <button
        id="btn-toggle-api-mode"
        type="button"
        onClick={toggleMode}
        title={
          isMock
            ? `Mock mode active. Click to switch to Live API (${baseUrl}).`
            : `Live API active (${baseUrl}). Click to switch to Mock mode.`
        }
        aria-pressed={!isMock}
        className={cn(
          'flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors',
          isMock
            ? 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
            : 'border-status-warning/40 bg-status-warning/10 text-ink hover:border-status-warning/60',
          className
        )}
      >
        <span className="flex items-center gap-2">
          {isMock ? (
            <FlaskConical className="h-3.5 w-3.5 text-ink-muted" />
          ) : (
            <Server className="h-3.5 w-3.5 text-status-warning" />
          )}
          <span>{isMock ? 'Mock Mode: ON' : 'Mock Mode: OFF'}</span>
        </span>
        <span
          className={cn(
            'rounded-full px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider',
            isMock
              ? 'bg-surface-subtle text-ink-muted'
              : 'bg-status-warning/20 text-status-warning'
          )}
        >
          {isMock ? 'mock' : 'live'}
        </span>
      </button>
    );
  }

  return (
    <button
      id="btn-toggle-api-mode"
      type="button"
      onClick={toggleMode}
      title={
        isMock
          ? `Mock mode active. Click to switch to Live API (${baseUrl}).`
          : `Live API active (${baseUrl}). Click to switch to Mock mode.`
      }
      aria-pressed={!isMock}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors',
        isMock
          ? 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
          : 'border-status-warning/50 bg-status-warning/10 text-status-warning hover:border-status-warning',
        className
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          isMock ? 'bg-ink-muted' : 'bg-status-warning animate-pulse'
        )}
      />
      <span>{isMock ? 'Mock: ON' : 'Live API'}</span>
    </button>
  );
}

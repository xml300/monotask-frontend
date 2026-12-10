import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react';
import { useApiMode } from '../../hooks/useApiMode';
import { isApiError } from '../../lib/api';
import { cn } from '../../lib/utils';
import { Badge } from './Badge';
import { Button } from './Button';

interface ErrorStateProps {
  title?: string;
  error: unknown;
  onRetry?: () => void;
  compact?: boolean;
  className?: string;
}

export function ErrorState({
  title = 'Request failed',
  error,
  onRetry,
  compact = false,
  className,
}: ErrorStateProps) {
  const { isMock, setMode } = useApiMode();
  const apiErr = isApiError(error) ? error : null;
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'An unexpected error occurred.';

  const isNetwork = apiErr?.code === 'NETWORK_ERROR';
  const statusLabel = apiErr
    ? apiErr.status === 0
      ? 'Offline'
      : `HTTP ${apiErr.status}`
    : null;

  const Icon = isNetwork ? WifiOff : AlertCircle;

  if (compact) {
    return (
      <div
        role="alert"
        className={cn(
          'rounded-xl border border-status-danger/30 bg-status-danger/5 p-3 text-xs',
          className
        )}
      >
        <div className="flex items-start gap-2">
          <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-danger" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-medium text-ink">{title}</span>
              {statusLabel && <Badge variant="danger">{statusLabel}</Badge>}
            </div>
            <p className="break-words text-ink-secondary">{message}</p>
            {(onRetry || !isMock) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onRetry && (
                  <Button type="button" variant="outline" size="sm" onClick={onRetry} className="h-6 px-2 text-[11px]">
                    <RefreshCw className="h-3 w-3" />
                    Retry
                  </Button>
                )}
                {!isMock && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setMode('mock')}
                    className="h-6 px-2 text-[11px]"
                  >
                    Switch to Mock
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-status-danger/30 bg-status-danger/5 px-6 py-12 text-center',
        className
      )}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-full border border-status-danger/30 bg-surface text-status-danger">
        <Icon className="h-5 w-5" />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <p className="text-sm font-semibold text-ink">{title}</p>
        {statusLabel && <Badge variant="danger">{statusLabel}</Badge>}
      </div>
      <p className="mt-1 max-w-md break-words text-xs text-ink-secondary">{message}</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {onRetry && (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </Button>
        )}
        {!isMock && (
          <Button type="button" variant="secondary" size="sm" onClick={() => setMode('mock')}>
            Switch back to Mock Mode
          </Button>
        )}
      </div>
    </div>
  );
}

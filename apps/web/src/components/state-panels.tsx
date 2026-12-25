import { AlertTriangle, Inbox, Loader2, Lock, PlugZap } from "lucide-react";

export function LoadingPanel({ label = "Loading workspace data..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center rounded-lg border bg-surface p-10 text-sm text-ink-muted">
      <Loader2 className="mr-2.5 h-4 w-4 animate-spin text-accent" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorPanel({
  title = "Unable to load data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
        <div className="flex-1">
          <p className="text-sm font-semibold text-ink">{title}</p>
          <p className="mt-1 text-sm text-ink-muted">{message}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-md border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function EmptyPanel({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed bg-surface p-10 text-center">
      <Inbox className="mb-3 h-8 w-8 text-ink-muted" />
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-md text-xs text-ink-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PermissionDeniedPanel({
  message = "Your current workspace role does not allow this action.",
}: {
  message?: string;
}) {
  return (
    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-5">
      <div className="flex items-start gap-3">
        <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
        <div>
          <p className="text-sm font-semibold text-ink">Permission denied</p>
          <p className="mt-1 text-sm text-ink-muted">{message}</p>
        </div>
      </div>
    </div>
  );
}

export function DisconnectedPanel({
  provider,
  reason,
}: {
  provider: string;
  reason: string;
}) {
  return (
    <div className="rounded-lg border bg-surface p-5">
      <div className="flex items-start gap-3">
        <PlugZap className="mt-0.5 h-5 w-5 shrink-0 text-ink-muted" />
        <div>
          <p className="text-sm font-semibold text-ink">{provider} is not connected</p>
          <p className="mt-1 text-sm text-ink-muted">{reason}</p>
        </div>
      </div>
    </div>
  );
}

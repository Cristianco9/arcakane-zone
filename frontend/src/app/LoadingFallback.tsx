export function LoadingFallback() {
  return (
    <div className="grid min-h-[60svh] place-items-center" role="status" aria-live="polite">
      <div className="flex items-center gap-3 text-sm text-muted">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-divider border-t-primary motion-reduce:animate-none" />
        Cargando vista…
      </div>
    </div>
  );
}

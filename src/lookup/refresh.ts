const STALE_AFTER_MS = 30_000;

export function createRefreshTriggers(refresh: () => void) {
  let lastNetwork: string | undefined;
  let leftAt: number | undefined;

  function network({ type, isConnected }: { type?: string; isConnected?: boolean }) {
    const current = `${type}:${isConnected}`;
    if (lastNetwork !== undefined && current !== lastNetwork && isConnected) refresh();
    lastNetwork = current;
  }

  function appState(status: string, now: number) {
    if (status !== 'active') {
      leftAt ??= now;
      return;
    }
    if (leftAt !== undefined && now - leftAt >= STALE_AFTER_MS) refresh();
    leftAt = undefined;
  }

  return { network, appState };
}

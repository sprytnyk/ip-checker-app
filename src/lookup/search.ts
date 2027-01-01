import { asLookupError, type Location, type LookupError } from '../lib/ip.ts';

export type SearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'error'; query: string; error: LookupError }
  | { status: 'ready'; query: string; location: Location };

export function createSearch(
  fetchLocation: (query: string) => Promise<Location>,
  publish: (state: SearchState) => void,
  remember: (ip: string) => void,
) {
  let runId = 0;

  async function run(query: string, save: boolean) {
    const id = ++runId;
    publish({ status: 'loading', query });
    let location: Location;
    try {
      location = await fetchLocation(query);
    } catch (error) {
      if (id === runId) publish({ status: 'error', query, error: asLookupError(error) });
      return;
    }
    if (id !== runId) return;
    publish({ status: 'ready', query, location });
    if (save) remember(location.ip);
  }

  function cancel() {
    runId++;
  }

  function reset() {
    cancel();
    publish({ status: 'idle' });
  }

  return {
    lookup: (query: string) => run(query, true),
    retry: (query: string) => run(query, false),
    reset,
    cancel,
  };
}

import { getRandomBytes } from 'expo-crypto';
import { useEffect, useState } from 'react';

import { useLookupHistory } from '@/hooks/use-lookup-history';
import { useMyIp } from '@/hooks/use-my-ip';
import { createIpApi } from '@/lib/api';
import { createSearch, type SearchState } from '@/lookup/search';

const api = createIpApi(fetch, getRandomBytes);

export function useLookup() {
  const device = useMyIp(api);
  const history = useLookupHistory();
  const [state, setState] = useState<SearchState>({ status: 'idle' });
  const [search] = useState(() => createSearch(api.fetchLocation, setState, history.add));

  useEffect(() => search.cancel, [search]);

  const busy = state.status === 'loading';
  const idle = state.status === 'idle';

  return {
    result: idle ? device.result : state,
    resolvers: idle ? device.resolvers : undefined,
    refreshing: idle ? device.refreshing && device.result.status !== 'loading' : busy,
    busy,
    history,
    lookup: search.lookup,
    reset: search.reset,
    refresh: idle ? device.refresh : () => search.retry(state.query),
  };
}

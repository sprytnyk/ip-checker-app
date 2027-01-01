import Storage from 'expo-sqlite/kv-store';
import { useState } from 'react';

import { createHistory, readHistory } from '@/lookup/history';

const STORAGE_KEY = 'lookup-history';

/** The last few IPs the user looked up, newest first. Stays on the device. */
export function useLookupHistory() {
  const [items, setItems] = useState(() => readHistory(() => Storage.getItemSync(STORAGE_KEY)));
  const [actions] = useState(() =>
    createHistory(items, (next) => {
      setItems(next);
      Storage.setItemSync(STORAGE_KEY, JSON.stringify(next));
    }),
  );

  return { items, ...actions };
}

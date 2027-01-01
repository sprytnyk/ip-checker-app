import { addNetworkStateListener } from 'expo-network';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { createDeviceCheck, type DeviceChecks, type DeviceState } from '@/lookup/device';
import { createRefreshTriggers } from '@/lookup/refresh';

export function useMyIp(api: DeviceChecks) {
  const [state, setState] = useState<DeviceState>({
    result: { status: 'loading' },
    resolvers: { status: 'loading' },
    refreshing: false,
  });
  const [check] = useState(() =>
    createDeviceCheck(api, (patch) => setState((previous) => ({ ...previous, ...patch }))),
  );

  useEffect(() => {
    check.load();
    const triggers = createRefreshTriggers(check.refresh);
    const network = addNetworkStateListener(triggers.network);
    const appState = AppState.addEventListener('change', (status) => {
      triggers.appState(status, Date.now());
    });

    return () => {
      check.cancel();
      network.remove();
      appState.remove();
    };
  }, [check]);

  return { ...state, refresh: check.refresh };
}

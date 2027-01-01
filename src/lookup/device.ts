import {
  asLookupError,
  type DnsLeakResult,
  type IpVersion,
  type Location,
  type LookupError,
  otherVersion,
} from '../lib/ip.ts';

export type DeviceChecks = {
  fetchLocation: () => Promise<Location>;
  probeAddress: (version: IpVersion) => Promise<string | null>;
  testDnsLeak: () => Promise<DnsLeakResult>;
};

export type ResolversState =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; result: DnsLeakResult };

export type DeviceState = {
  result:
    | { status: 'loading' }
    | { status: 'error'; error: LookupError }
    | { status: 'ready'; location: Location; otherAddress?: string | null };
  resolvers: ResolversState;
  refreshing: boolean;
};

export function createDeviceCheck(
  api: DeviceChecks,
  publish: (patch: Partial<DeviceState>) => void,
) {
  let runId = 0;

  async function checkAddress(id: number) {
    let location: Location;
    try {
      location = await api.fetchLocation();
    } catch (error) {
      if (id === runId) {
        publish({ refreshing: false, result: { status: 'error', error: asLookupError(error) } });
      }
      return;
    }
    if (id !== runId) return;
    publish({ refreshing: false, result: { status: 'ready', location } });

    const otherAddress = await api.probeAddress(otherVersion(location.version)).catch(() => null);
    if (id === runId) publish({ result: { status: 'ready', location, otherAddress } });
  }

  async function checkDns(id: number) {
    let result: DnsLeakResult;
    try {
      result = await api.testDnsLeak();
    } catch {
      if (id === runId) publish({ resolvers: { status: 'error' } });
      return;
    }
    if (id === runId) publish({ resolvers: { status: 'ready', result } });
  }

  async function load() {
    const id = ++runId;
    await Promise.all([checkAddress(id), checkDns(id)]);
  }

  function refresh() {
    publish({ refreshing: true, resolvers: { status: 'loading' } });
    return load();
  }

  function cancel() {
    runId++;
  }

  return { load, refresh, cancel };
}

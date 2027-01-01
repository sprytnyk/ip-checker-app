/**
 * Client for the IP Location API. Schema: https://ip.sprytnyk.dev/openapi.json
 */

import { API_HOST } from '../constants/api.ts';
import { type DnsLeakResult, type IpVersion, type Location, LookupError } from './ip.ts';

const REQUEST_TIMEOUT_MS = 10_000;
// Same budget the site gives its ipv4./ipv6. probes.
const PROBE_TIMEOUT_MS = 5_000;
// The DNS leak test's zone, served by the API's own nameserver.
const DNS_ZONE = `dns.${API_HOST}`;
// Several lookups, so resolvers that share the load all show up. Same count as the site.
const DNS_LOOKUPS = 6;

type Address = {
  ip: string;
  version: IpVersion;
};

type LocationResponse = Omit<Location, 'isoCode'> & { iso_code: string };

type DnsResponse = {
  leak: boolean | null;
  resolvers: (LocationResponse & { same_network: boolean | null })[];
};

function toLocation({ iso_code, ...location }: LocationResponse): Location {
  return { ...location, isoCode: iso_code };
}

/** Pulls a readable message out of `Message` (400/404/500) or `HTTPValidationError` (422). */
function errorDetail(body: unknown): string | undefined {
  if (typeof body !== 'object' || body === null || !('detail' in body)) return undefined;
  const { detail } = body;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && typeof detail[0]?.msg === 'string') return detail[0].msg;
  return undefined;
}

export function createIpApi(request: typeof fetch, getRandomBytes: (size: number) => Uint8Array) {
  async function fetchWithTimeout(
    url: string,
    timeoutMs: number,
    init?: RequestInit,
  ): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await request(url, { cache: 'no-store', ...init, signal: controller.signal });
    } catch {
      throw new LookupError(
        controller.signal.aborted
          ? 'The request timed out.'
          : "Couldn't reach the server. Check your connection.",
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async function getJson<T>(url: string, timeoutMs: number): Promise<T> {
    const response = await fetchWithTimeout(url, timeoutMs, {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
    });

    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      throw new LookupError(errorDetail(body) ?? 'Request failed.', response.status);
    }
    if (body === null) throw new LookupError('Request failed.');
    return body as T;
  }

  /** GET /api/ip/ for the caller's address, or /api/ip/{ip}/ for a given one. */
  async function fetchLocation(ip?: string): Promise<Location> {
    const path = ip === undefined ? '' : `${encodeURIComponent(ip)}/`;
    const url = `https://${API_HOST}/api/ip/${path}`;
    return toLocation(await getJson<LocationResponse>(url, REQUEST_TIMEOUT_MS));
  }

  /**
   * Finds the caller's address on one protocol. A request reaches the server over one
   * protocol only, so the ipv4. subdomain has only an A record and ipv6. only an AAAA
   * record.
   */
  async function probeAddress(version: IpVersion): Promise<string | null> {
    const data = await getJson<Address>(
      `https://ipv${version}.${API_HOST}/api/address/`,
      PROBE_TIMEOUT_MS,
    );
    return data.version === version ? data.ip : null;
  }

  /**
   * DNS leak test: looks up random names under dns.<host>, whose nameserver records which
   * resolvers asked, then fetches that list from GET /api/dns/{id}/. The lookups fail with
   * NXDOMAIN by design; only the query matters. The server compares each resolver's network
   * with the one of the address that fetches the list, so this must come from the device itself.
   */
  async function testDnsLeak(): Promise<DnsLeakResult> {
    // 32 random hex digits, the id format the server expects.
    const bytes = Array.from(getRandomBytes(16), (byte) => byte.toString(16).padStart(2, '0'));
    const testId = bytes.join('');
    await Promise.allSettled(
      Array.from({ length: DNS_LOOKUPS }, (_, n) =>
        fetchWithTimeout(`https://${testId}-${n}.${DNS_ZONE}/`, PROBE_TIMEOUT_MS),
      ),
    );
    const url = `https://${API_HOST}/api/dns/${testId}/`;
    const { leak, resolvers } = await getJson<DnsResponse>(url, REQUEST_TIMEOUT_MS);
    return {
      leak,
      resolvers: resolvers.map(({ same_network, ...location }) => ({
        ...toLocation(location),
        sameNetwork: same_network,
      })),
    };
  }

  return { fetchLocation, probeAddress, testDnsLeak };
}

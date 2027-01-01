export type IpVersion = 4 | 6;

export function otherVersion(version: IpVersion): IpVersion {
  return version === 4 ? 6 : 4;
}

export type Location = {
  country: string;
  isoCode: string;
  city: string;
  ip: string;
  version: IpVersion;
  org: string;
};

export type DnsResolver = Location & {
  /** Whether the resolver is on the requester's network (ASN organisation); null if unknown. */
  sameNetwork: boolean | null;
};

export type DnsLeakResult = {
  /** True if any resolver is on another network, null if that can't be told. */
  leak: boolean | null;
  resolvers: DnsResolver[];
};

export class LookupError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
    this.name = 'LookupError';
  }
}

export function asLookupError(error: unknown) {
  return error instanceof LookupError ? error : new LookupError('Something went wrong.');
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
// Loose on purpose: the server does the full parse and answers 400 for anything it rejects.
const IPV6_CHARS = /^[0-9a-f:.]+$/i;

/** Quick check before calling the API, so obvious typos don't cost a round trip. */
export function looksLikeIp(value: string): boolean {
  if (IPV4.test(value)) return true;
  return value.includes(':') && value.length <= 45 && IPV6_CHARS.test(value);
}

const location = {
  ip: '192.0.2.10',
  version: 4,
  city: 'Kyiv',
  country: 'Ukraine',
  isoCode: 'UA',
  org: 'Example ISP',
};

const noop = () => {};

export function useLookup() {
  return {
    result: { status: 'ready', location, otherAddress: '2001:db8::10' },
    resolvers: {
      status: 'ready',
      result: {
        leak: false,
        resolvers: [{ ...location, ip: '192.0.2.53', sameNetwork: true }],
      },
    },
    history: { items: [], remove: noop, clear: noop },
    refreshing: false,
    busy: false,
    lookup: noop,
    reset: noop,
    refresh: noop,
  };
}

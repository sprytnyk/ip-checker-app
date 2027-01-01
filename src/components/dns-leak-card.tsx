import { Pressable, Text, View } from 'react-native';

import { AddressText, Card, CardHeading, copy, Protocol } from '@/components/card';
import { Radius, Spacing, themedStyles, useWideLayout } from '@/constants/theme';
import type { DnsLeakResult, DnsResolver } from '@/lib/ip';
import type { ResolversState } from '@/lookup/device';

const NOTE =
  'These servers look up domain names for you. We compare their networks with yours. ' +
  'A resolver can use IPv6 even if you only have IPv4.';

export function DnsLeakCard({ state }: { state: ResolversState }) {
  return (
    <Card>
      <CardHeading title="DNS resolvers" note={NOTE} />
      <Results state={state} />
    </Card>
  );
}

function Results({ state }: { state: ResolversState }) {
  const styles = useStyles();
  if (state.status === 'loading') return <Text style={styles.detail}>Checking…</Text>;
  if (state.status === 'error') return <Text style={styles.detail}>Test failed</Text>;
  if (state.result.resolvers.length === 0) {
    return <Text style={styles.detail}>No resolvers detected</Text>;
  }
  return (
    <>
      <Verdict {...state.result} />
      <View>
        {state.result.resolvers.map((resolver, index) => (
          <Resolver key={resolver.ip} resolver={resolver} first={index === 0} />
        ))}
      </View>
    </>
  );
}

function Resolver({ resolver, first }: { resolver: DnsResolver; first: boolean }) {
  const styles = useStyles();
  const wide = useWideLayout();
  const { ip, version, sameNetwork } = resolver;
  return (
    <Pressable
      onPress={() => copy(ip)}
      accessibilityRole="button"
      accessibilityHint="Copies the address"
      style={({ pressed }) => [
        styles.resolver,
        wide && styles.wideResolver,
        !first && styles.divider,
        pressed && styles.pressed,
      ]}>
      <Protocol version={version} />
      <View style={wide ? styles.wideDetails : styles.details}>
        <View style={wide && styles.details}>
          <AddressText ip={ip} />
          <Text style={styles.detail}>
            {`${resolver.city}, ${resolver.country} (${resolver.isoCode}) · ${resolver.org}`}
          </Text>
        </View>
        {sameNetwork !== null && (
          <Text style={[styles.network, sameNetwork ? styles.ok : styles.bad]}>
            {sameNetwork ? 'Your network' : 'Other network'}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

function Verdict({ leak, resolvers }: DnsLeakResult) {
  const styles = useStyles();
  let title: string;
  let text: string;
  if (leak === true) {
    const outside = resolvers.filter((resolver) => resolver.sameNetwork === false);
    const orgs = [...new Set(outside.map((resolver) => resolver.org))].join(', ');
    title = 'Possible DNS leak';
    text =
      `We found ${outside.length} of ${resolvers.length} resolvers outside your network (${orgs}). ` +
      'If you use a VPN, check whether you or your VPN provider chose these resolvers. ' +
      'If neither of you did, DNS queries may bypass your VPN and reveal the sites you visit.';
  } else if (leak === false) {
    title = 'No apparent DNS leak';
    text =
      'Your IP address and all detected resolvers belong to the same organisation. ' +
      "That doesn't prove DNS queries take the same route as your other traffic.";
  } else {
    title = "Can't tell whether DNS leaks";
    text = "Some addresses aren't in the GeoIP database, so their networks can't be compared.";
  }
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.verdict, leak === true && styles.badBox, leak === false && styles.okBox]}>
      <Text
        accessibilityRole="header"
        style={[styles.title, leak === true && styles.bad, leak === false && styles.ok]}>
        {title}
      </Text>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const useStyles = themedStyles((c) => ({
  verdict: {
    gap: Spacing.one,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderRadius: Radius.control,
    backgroundColor: c.bg,
  },
  title: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600',
    color: c.ink,
  },
  text: {
    fontSize: 14,
    lineHeight: 21,
    color: c.ink,
  },
  okBox: { backgroundColor: c.okBg },
  badBox: { backgroundColor: c.badBg },
  ok: { color: c.ok },
  bad: { color: c.bad },
  resolver: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  wideResolver: {
    gap: Spacing.four,
  },
  divider: {
    marginTop: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: 1,
    borderTopColor: c.line,
  },
  pressed: { backgroundColor: c.pressed },
  details: { flex: 1 },
  wideDetails: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.four,
  },
  detail: {
    fontSize: 14,
    lineHeight: 21,
    color: c.muted,
  },
  network: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '500',
  },
}));

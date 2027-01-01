import { Pressable, Text, View } from 'react-native';

import { AddressText, Button, Card, CardHeading, copy, Protocol } from '@/components/card';
import { CopyIcon } from '@/components/icons';
import { Fonts, Radius, Spacing, themedStyles, useColors, useWideLayout } from '@/constants/theme';
import { type IpVersion, type Location, type LookupError, otherVersion } from '@/lib/ip';

const CHECKING = 'Checking…';

function Address({
  version,
  ip,
  primary = false,
}: {
  version: IpVersion;
  ip?: string | null;
  primary?: boolean;
}) {
  const styles = useStyles();
  const colors = useColors();
  const wide = useWideLayout();

  return (
    <Pressable
      disabled={!ip}
      onPress={ip ? () => copy(ip) : undefined}
      accessibilityRole={ip ? 'button' : undefined}
      accessibilityLabel={ip ? `Copy ${ip}` : undefined}
      hitSlop={4}
      style={({ pressed }) => [
        styles.address,
        wide && styles.wideAddress,
        pressed && styles.pressed,
      ]}>
      <Protocol version={version} />
      {ip ? (
        <>
          <AddressText ip={ip} primary={primary ? version : undefined} />
          {primary && <CopyIcon color={colors.muted} />}
        </>
      ) : (
        <Text style={styles.muted}>{ip === null ? 'Not detected' : CHECKING}</Text>
      )}
    </Pressable>
  );
}

export function LocationCard({
  query,
  otherAddress,
  location,
}: {
  query?: string;
  otherAddress?: string | null;
  location?: Location;
}) {
  const styles = useStyles();
  const wide = useWideLayout();
  const ip = location?.ip ?? query;
  const version = location?.version ?? (query?.includes(':') ? 6 : 4);

  return (
    <Card>
      <View style={styles.summary}>
        <CardHeading title={query === undefined ? 'Your IP address' : 'Lookup result'} />
        <View style={styles.addresses}>
          <Address primary version={version} ip={ip} />
          {query === undefined && <Address version={otherVersion(version)} ip={otherAddress} />}
        </View>
      </View>
      <View style={[styles.facts, wide && styles.wideFacts]}>
        <Fact label="Country" value={location && `${location.country} (${location.isoCode})`} />
        <Fact label="City" value={location?.city} />
        <Fact label="Organisation" value={location?.org} />
      </View>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value?: string }) {
  const styles = useStyles();
  const wide = useWideLayout();
  return (
    <View style={wide ? styles.column : styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text
        style={[styles.value, wide && styles.columnValue, value === undefined && styles.muted]}
        selectable>
        {value ?? CHECKING}
      </Text>
    </View>
  );
}

export function ErrorCard({ error, onRetry }: { error: LookupError; onRetry: () => void }) {
  const styles = useStyles();
  return (
    <Card>
      <CardHeading title="IP lookup failed" />
      <View style={styles.error} accessibilityRole="alert">
        {error.status !== undefined && <Text style={styles.status}>{error.status}</Text>}
        <Text style={styles.message}>{error.message}</Text>
      </View>
      <View style={styles.retry}>
        <Button title="Try again" onPress={onRetry} />
      </View>
    </Card>
  );
}

const useStyles = themedStyles((c) => ({
  summary: {
    gap: Spacing.three,
  },
  addresses: {
    gap: Spacing.two,
  },
  address: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  wideAddress: {
    gap: Spacing.four,
  },
  pressed: {
    backgroundColor: c.pressed,
  },
  muted: {
    fontSize: 14,
    lineHeight: 21,
    color: c.muted,
  },
  facts: {
    paddingTop: Spacing.four,
    borderTopWidth: 1,
    borderTopColor: c.line,
    gap: Spacing.two,
  },
  wideFacts: {
    marginTop: Spacing.one,
    flexDirection: 'row',
    gap: Spacing.four,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  column: {
    flex: 1,
    gap: Spacing.one,
  },
  value: {
    flexShrink: 1,
    textAlign: 'right',
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
    color: c.ink,
  },
  columnValue: {
    textAlign: 'left',
    fontSize: 16,
    lineHeight: 24,
  },
  error: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderRadius: Radius.control,
    backgroundColor: c.badBg,
  },
  status: {
    fontFamily: Fonts.mono,
    fontSize: 14,
    fontWeight: '500',
    color: c.bad,
  },
  message: {
    flexShrink: 1,
    color: c.ink,
    fontSize: 16,
    lineHeight: 24,
  },
  retry: {
    alignSelf: 'flex-start',
  },
}));

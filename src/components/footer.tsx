import Constants from 'expo-constants';
import { Text, View } from 'react-native';

import { ExternalLink } from '@/components/external-link';
import { Spacing, themedStyles, useWideLayout } from '@/constants/theme';
import { API_HOST } from '@/constants/api';

const APP_VERSION = Constants.expoConfig?.version;

export function Footer() {
  const styles = useStyles();
  const wide = useWideLayout();
  return (
    <View style={[styles.footer, wide && styles.wide]}>
      <Text style={styles.line}>
        Location data from{' '}
        <ExternalLink
          href="https://dev.maxmind.com/geoip/geolite2-free-geolocation-data/"
          style={styles.link}>
          MaxMind GeoLite2
        </ExternalLink>
      </Text>
      <Text style={styles.line}>
        <ExternalLink href={`https://${API_HOST}/docs/`} style={styles.link}>
          API documentation
        </ExternalLink>
      </Text>
      <Text style={styles.line}>
        Your data isn&apos;t collected. See the{' '}
        <ExternalLink href="https://github.com/sprytnyk/ip" style={styles.link}>
          source on GitHub
        </ExternalLink>
      </Text>
      {APP_VERSION !== undefined && <Text style={styles.line}>Version {APP_VERSION}</Text>}
    </View>
  );
}

const useStyles = themedStyles((c) => ({
  footer: {
    marginTop: 'auto',
    paddingTop: Spacing.two,
    gap: Spacing.two,
  },
  wide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: Spacing.five,
    paddingTop: Spacing.four,
  },
  line: {
    textAlign: 'center',
    fontSize: 13,
    lineHeight: 20,
    color: c.muted,
  },
  link: {
    color: c.link,
    textDecorationLine: 'underline',
  },
}));

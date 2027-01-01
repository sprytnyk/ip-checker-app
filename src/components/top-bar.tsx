import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OutlineButton } from '@/components/card';
import { ExternalLink } from '@/components/external-link';
import { GlobeIcon, MoonIcon, SunIcon } from '@/components/icons';
import { PageWidth, Radius, Spacing, themedStyles, useColors } from '@/constants/theme';
import { useThemeToggle } from '@/hooks/use-theme-preference';
import { API_HOST } from '@/constants/api';

export function TopBar({ onHome }: { onHome: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { scheme, toggle } = useThemeToggle();
  const label = scheme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme';

  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <View style={styles.content}>
        <Pressable
          onPress={onHome}
          accessibilityRole="button"
          accessibilityLabel="Back to my IP"
          hitSlop={6}
          style={styles.brand}>
          <View style={styles.logo}>
            <GlobeIcon color="#ffffff" />
          </View>
          <Text style={styles.name}>ip</Text>
        </Pressable>
        <ExternalLink href={`https://${API_HOST}/docs/`} asChild>
          <OutlineButton accessibilityLabel="API documentation" style={styles.api}>
            <Text style={styles.apiText}>API</Text>
          </OutlineButton>
        </ExternalLink>
        <OutlineButton onPress={toggle} accessibilityLabel={label}>
          {scheme === 'dark' ? <SunIcon color={colors.ink} /> : <MoonIcon color={colors.ink} />}
        </OutlineButton>
      </View>
    </View>
  );
}

const useStyles = themedStyles((c) => ({
  bar: {
    backgroundColor: c.panel,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  content: {
    width: '100%',
    maxWidth: PageWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    gap: Spacing.two,
  },
  brand: {
    marginRight: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  logo: {
    width: 32,
    height: 32,
    borderRadius: Radius.control,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accent,
  },
  name: {
    fontSize: 20,
    fontWeight: '600',
    color: c.ink,
  },
  api: {
    paddingHorizontal: Spacing.three,
  },
  apiText: {
    color: c.ink,
    fontSize: 14,
    fontWeight: '600',
  },
}));

import * as Clipboard from 'expo-clipboard';
import type { ReactNode } from 'react';
import {
  Platform,
  Pressable,
  type PressableProps,
  Text,
  ToastAndroid,
  useWindowDimensions,
  View,
  type ViewStyle,
} from 'react-native';

import { XIcon } from '@/components/icons';
import { Fonts, Radius, Spacing, themedStyles, useColors, useWideLayout } from '@/constants/theme';
import type { IpVersion } from '@/lib/ip';

export async function copy(value: string) {
  await Clipboard.setStringAsync(value);
  if (Platform.OS === 'android') ToastAndroid.show(`Copied ${value}`, ToastAndroid.SHORT);
}

export function Card({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const wide = useWideLayout();
  return <View style={[styles.card, wide && styles.wideCard]}>{children}</View>;
}

export function CardHeading({
  title,
  note,
  action,
}: {
  title: string;
  note?: string;
  action?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View>
      <View style={styles.heading}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {action}
      </View>
      {note && <Text style={styles.note}>{note}</Text>}
    </View>
  );
}

export function Protocol({ version }: { version: IpVersion }) {
  return <Text style={useStyles().protocol}>IPv{version}</Text>;
}

export function AddressText({ ip, primary }: { ip: string; primary?: IpVersion }) {
  const styles = useStyles();
  const wide = useWideLayout();
  const { width } = useWindowDimensions();
  const size =
    primary === 6
      ? Math.min(30, Math.max(18, width * 0.035))
      : Math.min(56, Math.max(20, width * 0.064));

  return (
    <Text
      accessibilityLabel={ip}
      adjustsFontSizeToFit={primary === 4}
      numberOfLines={primary === 4 ? 1 : undefined}
      textBreakStrategy="balanced"
      style={[
        styles.ip,
        wide && styles.wideIp,
        primary && styles.primary,
        primary && {
          fontSize: size,
          lineHeight: size * 1.15,
          letterSpacing: primary === 4 ? -0.03 * size : 0,
        },
      ]}>
      {ip.replaceAll(':', ':\u200b')}
    </Text>
  );
}

export function Button({
  title,
  onPress,
  disabled,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        disabled && styles.buttonDisabled,
        pressed && styles.buttonPressed,
      ]}>
      <Text style={[styles.buttonText, disabled && styles.disabledText]}>{title}</Text>
    </Pressable>
  );
}

export function ClearButton({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.clear, pressed && styles.pressed]}>
      <XIcon color={colors.muted} />
    </Pressable>
  );
}

export function OutlineButton({
  style,
  ...props
}: Omit<PressableProps, 'style'> & { style?: ViewStyle }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={4}
      {...props}
      style={({ pressed }) => [styles.outline, pressed && styles.pressed, style]}
    />
  );
}

const useStyles = themedStyles((c) => ({
  card: {
    padding: Spacing.four,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: Radius.card,
    gap: Spacing.four,
  },
  wideCard: {
    padding: Spacing.six,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  title: {
    flex: 1,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: c.ink,
  },
  note: {
    marginTop: Spacing.one,
    fontSize: 14,
    lineHeight: 21,
    color: c.muted,
  },
  protocol: {
    fontFamily: Fonts.mono,
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '500',
    color: c.muted,
  },
  ip: {
    flexShrink: 1,
    fontFamily: Fonts.mono,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    color: c.ink,
  },
  wideIp: {
    fontSize: 18,
    lineHeight: 25,
  },
  primary: {
    color: c.link,
    fontWeight: '600',
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    minHeight: 44,
    borderRadius: Radius.control,
    backgroundColor: c.accent,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonDisabled: {
    backgroundColor: c.line,
  },
  disabledText: {
    color: c.muted,
  },
  clear: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.control,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  outline: {
    minWidth: 36,
    minHeight: 36,
    paddingHorizontal: Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: Radius.control,
    backgroundColor: c.panel,
  },
  pressed: {
    backgroundColor: c.pressed,
  },
}));

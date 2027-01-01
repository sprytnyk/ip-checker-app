import { Pressable, Text, View } from 'react-native';

import { AddressText, Card, CardHeading, ClearButton } from '@/components/card';
import { Spacing, themedStyles } from '@/constants/theme';

type Props = {
  items: string[];
  onSelect: (ip: string) => void;
  onRemove: (ip: string) => void;
  onClear: () => void;
};

export function HistoryList({ items, onSelect, onRemove, onClear }: Props) {
  const styles = useStyles();
  if (items.length === 0) return null;

  return (
    <Card>
      <CardHeading
        title="Recent lookups"
        note="Saved only on this phone"
        action={
          <Pressable onPress={onClear} hitSlop={8} accessibilityRole="button">
            {({ pressed }) => (
              <Text style={[styles.clear, pressed && styles.clearPressed]}>Clear all</Text>
            )}
          </Pressable>
        }
      />
      <View>
        {items.map((ip, index) => (
          <View key={ip} style={[styles.row, index > 0 && styles.divider]}>
            <Pressable
              onPress={() => onSelect(ip)}
              accessibilityRole="button"
              accessibilityLabel={`Look up ${ip}`}
              style={({ pressed }) => [styles.lookup, pressed && styles.pressed]}>
              <AddressText ip={ip} />
            </Pressable>
            <ClearButton label={`Remove ${ip} from history`} onPress={() => onRemove(ip)} />
          </View>
        ))}
      </View>
    </Card>
  );
}

const useStyles = themedStyles((c) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  divider: {
    borderTopColor: c.line,
    borderTopWidth: 1,
  },
  lookup: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: Spacing.two,
  },
  pressed: {
    backgroundColor: c.pressed,
  },
  clear: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: c.link,
  },
  clearPressed: {
    opacity: 0.6,
  },
}));

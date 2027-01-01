import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { Button, ClearButton } from '@/components/card';
import { Radius, Spacing, themedStyles, useColors } from '@/constants/theme';
import { looksLikeIp } from '@/lib/ip';

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  onSubmit: (ip: string) => void;
  busy?: boolean;
};

export function SearchBar({ value, onChangeText, onSubmit, busy }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const [invalidText, setInvalidText] = useState<string>();
  const [focused, setFocused] = useState(false);
  const ip = value.trim();
  const disabled = busy || !ip;
  const invalid = value === invalidText;

  function changeText(text: string) {
    setInvalidText(undefined);
    onChangeText(text);
  }

  function submit() {
    if (disabled) return;
    if (!looksLikeIp(ip)) {
      setInvalidText(value);
      return;
    }
    onSubmit(ip);
  }

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <View
          style={[styles.field, focused && styles.fieldFocused, invalid && styles.fieldInvalid]}>
          <TextInput
            value={value}
            onChangeText={changeText}
            onSubmitEditing={submit}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="IP address"
            placeholderTextColor={colors.muted}
            cursorColor={colors.accent}
            selectionColor={`${colors.link}40`}
            selectionHandleColor={colors.accent}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            inputMode="url"
            returnKeyType="search"
            accessibilityLabel="IP address to look up"
            style={styles.input}
          />
          {value.length > 0 && <ClearButton label="Clear" onPress={() => changeText('')} />}
        </View>
        <Button title="Look up" onPress={submit} disabled={disabled} />
      </View>
      {invalid && <Text style={styles.error}>Enter a valid IPv4 or IPv6 address</Text>}
    </View>
  );
}

const useStyles = themedStyles((c) => ({
  container: {
    gap: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingStart: Spacing.three,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: Radius.control,
  },
  fieldFocused: {
    borderColor: c.accent,
  },
  fieldInvalid: {
    borderColor: c.bad,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    fontSize: 16,
    color: c.ink,
  },
  error: {
    paddingHorizontal: Spacing.one,
    fontSize: 14,
    color: c.bad,
  },
}));

import { StyleSheet, useColorScheme, useWindowDimensions } from 'react-native';

const light = {
  bg: '#f1f5fc',
  panel: '#ffffff',
  ink: '#111d34',
  muted: '#4a5b74',
  line: '#dce3ed',
  accent: '#1d4ed8',
  link: '#1d4ed8',
  pressed: '#eaf1ff',
  ok: '#047857',
  okBg: '#effaf5',
  bad: '#be123c',
  badBg: '#fff1f2',
};

export type Palette = typeof light;

const dark: Palette = {
  bg: '#101724',
  panel: '#151f32',
  ink: '#f1f5fd',
  muted: '#b6c4da',
  line: '#303f55',
  accent: '#3364e2',
  link: '#8cb4ff',
  pressed: '#293d60',
  ok: '#7dd3ae',
  okBg: '#122e31',
  bad: '#fda4af',
  badBg: '#372230',
};

export const Palettes = { light, dark } as const;

export type Scheme = keyof typeof Palettes;

export function useScheme(): Scheme {
  return useColorScheme() === 'dark' ? 'dark' : 'light';
}

export function useColors(): Palette {
  return Palettes[useScheme()];
}

type Styles = Parameters<typeof StyleSheet.create>[0];

/**
 * Builds a style sheet for each scheme once, and returns a hook that picks the current one.
 * Used as `const useStyles = themedStyles((c) => ({ ... }))`.
 */
export function themedStyles<T extends Styles>(make: (colors: Palette) => T) {
  const sheets = {
    light: StyleSheet.create(make(light)),
    dark: StyleSheet.create(make(dark)),
  };
  return function useStyles() {
    return sheets[useScheme()];
  };
}

export function useWideLayout() {
  const { width, fontScale } = useWindowDimensions();
  return width > 704 * fontScale;
}

export const Fonts = {
  mono: 'monospace',
} as const;

export const Spacing = {
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 20,
  six: 24,
  seven: 32,
} as const;

export const PageWidth = 864 + 2 * Spacing.four;

export const Radius = {
  control: 8,
  card: 12,
} as const;

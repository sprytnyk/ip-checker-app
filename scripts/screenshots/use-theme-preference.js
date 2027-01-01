import { createContext, useContext } from 'react';

export const PreviewTheme = createContext('light');

export function useColorScheme() {
  return useContext(PreviewTheme);
}

export function applySavedTheme() {}

export function useThemeToggle() {
  return { scheme: useColorScheme(), toggle: () => {} };
}

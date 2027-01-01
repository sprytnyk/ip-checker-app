import { useEffect, useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaView } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import HomeScreen from '@/app/index';
import { PreviewTheme } from '@/hooks/use-theme-preference';

const endpoint = 'http://127.0.0.1:PREVIEW_PORT/__preview/';
const insets = { top: 0, bottom: 0, left: 0, right: 0 };

export default function Preview() {
  const page = useRef(null);
  const [scheme, setScheme] = useState('light');

  useEffect(() => {
    let active = true;
    async function capture() {
      while (active) {
        const response = await fetch(endpoint + 'ready', { method: 'POST' });
        if ((await response.text()) === 'capture') break;
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      if (!active) return;
      const body = await captureRef(page, {
        result: 'base64',
        format: 'png',
        snapshotContentContainer: true,
      });
      const result = await fetch(endpoint + scheme, { method: 'POST', body });
      if (active && result.ok && scheme === 'light') setScheme('dark');
    }
    const timer = setTimeout(capture, 800);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [scheme]);

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <ScrollView ref={page} removeClippedSubviews={false}>
        <SafeAreaInsetsContext.Provider value={insets}>
          <PreviewTheme.Provider value={scheme}>
            <HomeScreen />
          </PreviewTheme.Provider>
        </SafeAreaInsetsContext.Provider>
      </ScrollView>
    </SafeAreaView>
  );
}

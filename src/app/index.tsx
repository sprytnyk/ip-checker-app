import { useRef, useState } from 'react';
import { RefreshControl, ScrollView, type ScrollViewInstance, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OutlineButton } from '@/components/card';
import { DnsLeakCard } from '@/components/dns-leak-card';
import { Footer } from '@/components/footer';
import { HistoryList } from '@/components/history-list';
import { ArrowLeftIcon } from '@/components/icons';
import { ErrorCard, LocationCard } from '@/components/location-card';
import { SearchBar } from '@/components/search-bar';
import { TopBar } from '@/components/top-bar';
import { PageWidth, Spacing, themedStyles, useColors, useWideLayout } from '@/constants/theme';
import { useLookup } from '@/hooks/use-lookup';

export default function HomeScreen() {
  const styles = useStyles();
  const colors = useColors();
  const wide = useWideLayout();
  const insets = useSafeAreaInsets();
  const { result, resolvers, refreshing, busy, history, lookup, reset, refresh } = useLookup();
  const scroll = useRef<ScrollViewInstance>(null);
  const [searchText, setSearchText] = useState('');

  const showingLookup = 'query' in result;

  function search(ip: string) {
    setSearchText(ip);
    scroll.current?.scrollTo({ y: 0 });
    lookup(ip);
  }

  function home() {
    reset();
    scroll.current?.scrollTo({ y: 0 });
  }

  return (
    <View style={styles.screen}>
      <TopBar onHome={home} />
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.page,
          {
            paddingTop: wide ? Spacing.seven : Spacing.four,
            paddingBottom: insets.bottom + Spacing.five,
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            colors={[colors.accent]}
            progressBackgroundColor={colors.panel}
          />
        }>
        <SearchBar value={searchText} onChangeText={setSearchText} onSubmit={search} busy={busy} />

        {showingLookup && (
          <OutlineButton onPress={home} style={styles.back}>
            <ArrowLeftIcon color={colors.ink} />
            <Text style={styles.backText}>Back to my IP</Text>
          </OutlineButton>
        )}
        {result.status === 'error' ? (
          <ErrorCard error={result.error} onRetry={refresh} />
        ) : (
          <LocationCard
            query={showingLookup ? result.query : undefined}
            location={result.status === 'ready' ? result.location : undefined}
            otherAddress={'otherAddress' in result ? result.otherAddress : undefined}
          />
        )}

        {/* The leak test is about this device, so it's hidden while showing someone else's IP. */}
        {resolvers && <DnsLeakCard state={resolvers} />}

        <HistoryList
          items={history.items}
          onSelect={search}
          onRemove={history.remove}
          onClear={history.clear}
        />

        <Footer />
      </ScrollView>
    </View>
  );
}

const useStyles = themedStyles((c) => ({
  screen: {
    flex: 1,
    backgroundColor: c.bg,
  },
  page: {
    flexGrow: 1,
    width: '100%',
    maxWidth: PageWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  back: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.three,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    color: c.ink,
  },
}));

import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CardArt } from '../../components/ui';
import { bestPrice, displayImage, GAMES, type GameKey } from '../../data/types';
import { displayName } from '../../recognition/printings';
import { formatUsd, tierFor } from '../../pricing/tiers';
import { useAppState } from '../../state/AppState';
import { colors, radius, type } from '../../theme';

type Filter = 'all' | 'hits' | GameKey;

export default function CollectionScreen() {
  const { collection } = useAppState();
  const [filter, setFilter] = useState<Filter>('all');

  const total = collection.reduce((sum, c) => sum + (bestPrice(c) ?? 0), 0);
  const best = useMemo(() => [...collection].sort((a, b) => (bestPrice(b) ?? 0) - (bestPrice(a) ?? 0))[0], [collection]);
  const shown = collection.filter((c) =>
    filter === 'all' ? true : filter === 'hits' ? ['hit', 'big'].includes(tierFor(bestPrice(c)).key) : c.game === filter,
  );
  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'hits', label: 'Hits only' },
    ...GAMES.filter((g) => collection.some((c) => c.game === g.key)).map((g) => ({ key: g.key as Filter, label: g.label })),
  ];

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}><Text style={type.title} accessibilityRole="header">Collection</Text></View>

      <View style={styles.valueCard}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={type.small}>Collection value</Text>
          <Text style={type.small}>{collection.length} cards</Text>
        </View>
        <Text style={styles.value}>{formatUsd(total)}</Text>
        <Text style={type.small}>Today's market prices. Value history starts once price history is added.</Text>
      </View>

      {best && bestPrice(best) ? (
        <View style={styles.best}>
          <CardArt uri={displayImage(best)} width={38} />
          <View style={{ flex: 1 }}>
            <Text style={styles.bestLabel}>BEST PULL</Text>
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{displayName(best)}</Text>
            <Text style={type.small}>{[best.set, best.number].filter(Boolean).join(' ')}</Text>
          </View>
          <Text style={{ color: colors.accent, fontSize: 20, fontWeight: '700' }}>{formatUsd(bestPrice(best)!)}</Text>
        </View>
      ) : null}

      <View style={styles.filters}>
        {filters.map((f) => (
          <Pressable
            key={f.key}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === f.key }}
            onPress={() => setFilter(f.key)}
            style={[styles.filter, filter === f.key && styles.filterOn]}
          >
            <Text style={{ color: filter === f.key ? colors.background : colors.textSoft, fontSize: 13, fontWeight: '600' }}>{f.label}</Text>
          </Pressable>
        ))}
      </View>

      <FlatList
        data={shown}
        numColumns={3}
        keyExtractor={(c) => String(c.id)}
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingBottom: 24 }}
        ListEmptyComponent={<Text style={[type.small, { textAlign: 'center', marginTop: 32 }]}>Cards you add after a scan show up here.</Text>}
        renderItem={({ item }) => {
          const price = bestPrice(item);
          const tier = tierFor(price);
          return (
            <View style={{ flex: 1 / 3 }}>
              <CardArt uri={displayImage(item)} width={104} glow={tier.key === 'hit' || tier.key === 'big' ? tier.color : undefined} />
              <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600', marginTop: 5 }}>{price == null ? '—' : formatUsd(price)}</Text>
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  valueCard: { marginHorizontal: 16, padding: 18, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  value: { color: colors.text, fontSize: 40, fontWeight: '700', letterSpacing: -1.5, marginVertical: 4 },
  best: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.accentCard, borderWidth: 1, borderColor: colors.accentBorder },
  bestLabel: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
  filter: { height: 34, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: colors.borderStrong, justifyContent: 'center' },
  filterOn: { backgroundColor: colors.text, borderColor: colors.text },
});

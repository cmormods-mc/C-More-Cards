// Show Mode: a running session for card shows and bulk sorting. Every card
// scanned while a session is on is logged here with its price.

import { router } from 'expo-router';
import { FlatList, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Button, CardArt } from '../../components/ui';
import { formatUsd, tierFor } from '../../pricing/tiers';
import { displayImage } from '../../data/types';
import { displayName } from '../../recognition/printings';
import { useAppState, type SessionScan } from '../../state/AppState';
import { colors, radius, type } from '../../theme';

function toCsv(scans: SessionScan[]): string {
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = scans.map((s) =>
    [new Date(s.at).toISOString(), s.card.game, s.card.name, s.card.set, s.card.number ?? '', s.price?.toFixed(2) ?? '', s.card.url].map((v) => escape(String(v))).join(','),
  );
  return ['scanned_at,game,name,set,number,market_price_usd,tcgplayer_url', ...rows].join('\n');
}

function minutesSince(start: number): string {
  const mins = Math.floor((Date.now() - start) / 60000);
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export default function ShowModeScreen() {
  const app = useAppState();
  const session = app.session;

  if (!session) {
    return (
      <SafeAreaView style={styles.screen} edges={['top']}>
        <View style={styles.header}><Text style={type.title} accessibilityRole="header">Show Mode</Text></View>
        <View style={styles.empty}>
          <Text style={[type.heading, { textAlign: 'center' }]}>Price a whole binder</Text>
          <Text style={[type.small, { textAlign: 'center', marginTop: 8, fontSize: 14 }]}>
            Start a session and every card you scan is logged with its price and a running total. Export it as a spreadsheet when you're done.
          </Text>
          <Button label="Start session" onPress={() => { app.startSession(); router.navigate('/'); }} style={{ marginTop: 24, alignSelf: 'stretch' }} />
        </View>
      </SafeAreaView>
    );
  }

  const total = session.scans.reduce((sum, s) => sum + (s.price ?? 0), 0);
  const bigHits = session.scans.filter((s) => tierFor(s.price).key === 'big').length;
  const average = session.scans.length ? total / session.scans.length : 0;
  const last = session.scans[0];

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={type.title} accessibilityRole="header">Show Mode</Text>
          <View style={styles.live}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/glasses')} style={styles.glassesChip}>
          <Icon name="glasses" size={18} color={colors.positive} />
          <Text style={{ color: colors.textSoft, fontSize: 12 }}>Glasses</Text>
        </Pressable>
      </View>

      <View style={styles.totalCard}>
        <Text style={type.small}>Session total</Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
          <Text style={styles.total}>{formatUsd(total)}</Text>
          {last?.price ? <View style={styles.delta}><Text style={styles.deltaText}>+{formatUsd(last.price)}</Text></View> : null}
        </View>
        <View style={styles.stats}>
          <Stat value={String(session.scans.length)} label="cards" />
          <Stat value={String(bigHits)} label="big hits" color={colors.accent} />
          <Stat value={formatUsd(average)} label="avg per card" />
        </View>
      </View>

      <View style={styles.listHeader}>
        <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>Recent scans</Text>
        <Text style={type.small}>{minutesSince(session.startedAt)} session</Text>
      </View>

      <FlatList
        data={session.scans}
        keyExtractor={(s) => `${s.card.id}-${s.at}`}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 6, paddingBottom: 12 }}
        ListEmptyComponent={<Text style={[type.small, { textAlign: 'center', marginTop: 24 }]}>Scan a card to start the list.</Text>}
        renderItem={({ item, index }) => {
          const tier = tierFor(item.price);
          return (
            <View style={[styles.row, index === 0 && tier.key === 'big' && styles.rowHighlight]}>
              <CardArt uri={displayImage(item.card)} width={36} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{displayName(item.card)}</Text>
                <Text style={type.small}>{[item.card.set, item.card.number].filter(Boolean).join(' ')}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: tier.key === 'big' ? colors.accent : colors.text, fontSize: 15, fontWeight: '700' }}>
                  {item.price == null ? '—' : formatUsd(item.price)}
                </Text>
                <Text style={{ fontSize: 11, fontWeight: '600', color: tier.key === 'bulk' ? colors.textMuted : tier.color }}>{tier.label}</Text>
              </View>
            </View>
          );
        }}
      />

      <View style={styles.footer}>
        <Button label="Export CSV" variant="secondary" style={{ flex: 1, height: 52 }} onPress={() => Share.share({ message: toCsv(session.scans), title: 'Show Mode session' })} />
        <Button label="End session" style={{ flex: 1, height: 52 }} onPress={app.endSession} />
      </View>
    </SafeAreaView>
  );
}

function Stat({ value, label, color = colors.text }: { value: string; label: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={{ color, fontSize: 18, fontWeight: '700' }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  empty: { flex: 1, justifyContent: 'center', padding: 28 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.accentWash },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  liveText: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  glassesChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.surfaceRaised },
  totalCard: { marginHorizontal: 16, padding: 20, borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  total: { color: colors.text, fontSize: 44, fontWeight: '700', letterSpacing: -1.5 },
  delta: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.accentWash },
  deltaText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  stats: { flexDirection: 'row', gap: 8, marginTop: 16 },
  stat: { flex: 1, padding: 10, borderRadius: 12, backgroundColor: colors.surfaceSunken },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.md, backgroundColor: colors.surface },
  rowHighlight: { backgroundColor: colors.accentCard, borderWidth: 1, borderColor: colors.accentBorder },
  footer: { flexDirection: 'row', gap: 10, padding: 16 },
});

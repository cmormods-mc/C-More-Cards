import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { bestPrice, GAMES, type GameKey } from '../../data/types';
import { formatUsd } from '../../pricing/tiers';
import { useAppState, type Plan } from '../../state/AppState';
import { colors, radius, type } from '../../theme';

const PLAN_LABEL: Record<Plan, string> = {
  free: 'Free · 5 scans a day',
  daypass: 'Show Day Pass',
  collector: 'Collector · $4.99/mo',
  dealer: 'Dealer Pro · $19.99/mo',
  founder: 'Founder lifetime',
};

export default function ProfileScreen() {
  const app = useAppState();
  const total = app.collection.reduce((sum, c) => sum + (bestPrice(c) ?? 0), 0);
  const best = Math.max(0, ...app.collection.map((c) => bestPrice(c) ?? 0));
  const dayPass = app.dayPassUntil != null && app.dayPassUntil > Date.now();

  const toggleGame = (game: GameKey, on: boolean) => {
    const games = on ? [...new Set([...app.games, game])] : app.games.filter((g) => g !== game);
    if (games.length) app.update({ games });
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={styles.header}><Text style={type.title} accessibilityRole="header">Profile</Text></View>

        <View style={styles.stats}>
          <Stat value={String(app.collection.length)} label="cards saved" />
          <Stat value={best ? formatUsd(best) : '—'} label="best pull" color={colors.accent} />
          <Stat value={formatUsd(total)} label="collection" />
        </View>

        <View style={styles.plan}>
          <Text style={styles.planLabel}>YOUR PLAN</Text>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 2 }}>{dayPass && app.plan === 'free' ? PLAN_LABEL.daypass : PLAN_LABEL[app.plan]}</Text>
          {app.plan !== 'dealer' ? (
            <Pressable accessibilityRole="button" onPress={() => router.push('/paywall')} style={styles.upsell}>
              <Text style={{ flex: 1, color: colors.textSoft, fontSize: 13 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>Upgrade</Text> for unlimited scans, Show Mode totals and CSV export
              </Text>
              <Icon name="next" size={18} color={colors.accent} />
            </Pressable>
          ) : null}
        </View>

        <Text style={styles.section}>GAMES TO SCAN</Text>
        <View style={styles.list}>
          {GAMES.map((g, i) => (
            <View key={g.key} style={[styles.row, i < GAMES.length - 1 && styles.divider]}>
              <Text style={styles.rowLabel}>{g.label}</Text>
              <Switch
                accessibilityLabel={`Scan ${g.label} cards`}
                value={app.games.includes(g.key)}
                onValueChange={(on) => toggleGame(g.key, on)}
                trackColor={{ true: colors.accent, false: colors.borderStrong }}
              />
            </View>
          ))}
        </View>

        <Text style={styles.section}>SETTINGS</Text>
        <View style={styles.list}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/glasses')} style={[styles.row, styles.divider]}>
            <Icon name="glasses" size={20} color={colors.textSoft} />
            <Text style={[styles.rowLabel, { flex: 1 }]}>Glasses mode</Text>
            <Text style={type.small}>Set up</Text>
          </Pressable>
          <View style={styles.row}>
            <Text style={[styles.rowLabel, { flex: 1 }]}>Reduce motion</Text>
            <Switch
              accessibilityLabel="Reduce motion"
              value={app.reduceMotion}
              onValueChange={(reduceMotion) => app.update({ reduceMotion })}
              trackColor={{ true: colors.accent, false: colors.borderStrong }}
            />
          </View>
        </View>

        <Text style={[type.small, { textAlign: 'center', marginTop: 20 }]}>Prices: TCGplayer market prices via tcgcsv.com, updated daily.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label, color = colors.text }: { value: string; label: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={{ color, fontSize: 17, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  stats: { flexDirection: 'row', gap: 8, marginHorizontal: 16 },
  stat: { flex: 1, padding: 12, borderRadius: radius.md, backgroundColor: colors.surface },
  plan: { margin: 16, marginBottom: 0, padding: 16, borderRadius: radius.lg, backgroundColor: colors.accentCard, borderWidth: 1, borderColor: colors.accentBorder },
  planLabel: { color: colors.accent, fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  upsell: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.accentBorder },
  section: { color: colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 22, marginBottom: 8, marginHorizontal: 20 },
  list: { marginHorizontal: 16, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 52 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { color: colors.text, fontSize: 14, fontWeight: '600', flex: 1 },
});

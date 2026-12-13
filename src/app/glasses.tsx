import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Button, IconButton } from '../components/ui';
import { glasses, spokenResult } from '../glasses';
import { TIERS } from '../pricing/tiers';
import { colors, radius } from '../theme';

const SOUNDS: Record<string, string> = {
  bulk: 'Price only, no sound',
  nice: 'Soft tick',
  hit: 'Double chime',
  big: 'Fanfare + vibration',
};

export default function GlassesScreen() {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [speak, setSpeak] = useState(true);
  const [chime, setChime] = useState(true);
  const [lens, setLens] = useState(true);

  useEffect(() => {
    glasses.isAvailable().then(setAvailable);
  }, []);

  const connect = async () => {
    try {
      await glasses.connect();
      router.navigate('/show');
    } catch (error) {
      Alert.alert('Glasses not available yet', (error as Error).message);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <IconButton icon="back" label="Back" onPress={() => router.back()} />
        <Text style={styles.title} accessibilityRole="header">Glasses mode</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        <View style={[styles.card, { flexDirection: 'row', alignItems: 'center', gap: 14 }]}>
          <View style={styles.glassesIcon}><Icon name="glasses" size={30} color={available ? colors.positive : colors.textMuted} /></View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{available ? 'Glasses connected' : 'No glasses connected'}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>Look at a card for about a second to scan it</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.section}>WHAT YOU'LL HEAR</Text>
          <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', fontStyle: 'italic', marginTop: 10 }}>
            "{spokenResult('Emberwing ex', 142.5, 'Big hit')}"
          </Text>
          <View style={styles.grid}>
            {TIERS.map((t) => (
              <View key={t.key} style={styles.cell}>
                <Text style={{ color: t.key === 'bulk' ? colors.textSoft : t.color, fontWeight: '700', fontSize: 12 }}>{t.label}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>{SOUNDS[t.key]}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={[styles.card, { paddingVertical: 4 }]}>
          <Row label="Speak prices aloud" value={speak} onChange={setSpeak} divider />
          <Row label="Chime for hits" value={chime} onChange={setChime} divider />
          <Row label="Show on lens display" hint="Display glasses only" value={lens} onChange={setLens} />
        </View>
      </ScrollView>
      <View style={{ padding: 16 }}>
        <Button label="Start hands-free session" onPress={connect} />
      </View>
    </SafeAreaView>
  );
}

function Row({ label, hint, value, onChange, divider }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; divider?: boolean }) {
  return (
    <View style={[styles.row, divider && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>{label}</Text>
        {hint ? <Text style={{ color: colors.textMuted, fontSize: 12 }}>{hint}</Text> : null}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: colors.accent, false: colors.borderStrong }} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingTop: 8 },
  title: { color: colors.text, fontSize: 24, fontWeight: '700' },
  card: { padding: 16, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  glassesIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: colors.surfaceSunken, alignItems: 'center', justifyContent: 'center' },
  section: { color: colors.textMuted, fontSize: 12, fontWeight: '700', letterSpacing: 0.6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  cell: { width: '48%', padding: 10, borderRadius: radius.sm, backgroundColor: colors.surfaceSunken },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, gap: 12 },
});

import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../components/Icon';
import { Button } from '../components/ui';
import { TIERS } from '../pricing/tiers';
import { useAppState } from '../state/AppState';
import { colors } from '../theme';

const FEATURES: { icon: IconName; text: string }[] = [
  { icon: 'scan', text: 'Pokémon, Magic and Riftbound prices, updated daily' },
  { icon: 'collection', text: 'Track what your whole collection is worth' },
  { icon: 'glasses', text: 'Hands-free with smart glasses, coming soon' },
];

export default function OnboardingScreen() {
  const { update } = useAppState();
  const [, nice, hit, big] = TIERS;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.hero} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.card, { left: '18%', top: 70, backgroundColor: '#8FB0DD', transform: [{ rotate: '-14deg' }] }]} />
        <View style={[styles.card, { right: '18%', top: 70, backgroundColor: '#C9A23E', transform: [{ rotate: '12deg' }] }]} />
        <View style={[styles.card, styles.heroCard]} />
        <View style={[styles.tag, { right: '14%', top: 26, backgroundColor: big.color }]}><Text style={[styles.tagText, { color: big.onColor }]}>$142.50</Text></View>
        <View style={[styles.tag, { left: '8%', top: 230, backgroundColor: hit.color }]}><Text style={[styles.tagText, { color: hit.onColor }]}>$27.00</Text></View>
        <View style={[styles.tag, { right: '10%', top: 262, backgroundColor: nice.color }]}><Text style={[styles.tagText, { color: nice.onColor }]}>$12.80</Text></View>
      </View>

      <View style={{ paddingHorizontal: 24, flex: 1 }}>
        <Text style={styles.title} accessibilityRole="header">Point. Scan. Know what it's worth.</Text>
        <Text style={styles.body}>Live market prices for your trading cards in about a second. No account needed to start.</Text>
        <View style={{ gap: 12, marginTop: 22 }}>
          {FEATURES.map((f) => (
            <View key={f.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={styles.featureIcon}><Icon name={f.icon} size={18} color={colors.accent} /></View>
              <Text style={{ color: colors.text, fontSize: 14, flex: 1 }}>{f.text}</Text>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 'auto', paddingBottom: 16, gap: 10 }}>
          <Button
            label="Start scanning"
            onPress={() => {
              update({ onboarded: true });
              router.replace('/');
            }}
          />
          <Text style={{ color: colors.textMuted, fontSize: 12, textAlign: 'center' }}>We'll ask for camera access next</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  hero: { height: 310 },
  card: { position: 'absolute', width: 132, height: 184, borderRadius: 12 },
  heroCard: { alignSelf: 'center', top: 48, width: 142, height: 198, backgroundColor: '#E98B4A', borderWidth: 3, borderColor: colors.accent, shadowColor: colors.accent, shadowOpacity: 0.5, shadowRadius: 30 },
  tag: { position: 'absolute', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  tagText: { fontSize: 15, fontWeight: '700' },
  title: { color: colors.text, fontSize: 34, fontWeight: '700', letterSpacing: -1, lineHeight: 38 },
  body: { marginTop: 12, color: colors.textSoft, fontSize: 15, lineHeight: 22 },
  featureIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: colors.accentWash, alignItems: 'center', justifyContent: 'center' },
});

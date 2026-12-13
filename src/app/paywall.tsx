// Shown when the free scans run out, or from "Day Pass" / "Upgrade".
// Purchases aren't connected yet: choosing a plan only changes local state so
// the flow can be tested. Wire in in-app purchases or US web checkout later.

import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../components/Icon';
import { Button, IconButton } from '../components/ui';
import { useAppState, type Plan } from '../state/AppState';
import { colors } from '../theme';

type Choice = 'daypass' | 'collector' | 'founder';

const OPTIONS: { key: Choice; title: string; detail: string; price: string; per: string }[] = [
  { key: 'daypass', title: 'Show Day Pass', detail: 'Unlimited scans for 24 hours', price: '$2.99', per: 'one time' },
  { key: 'collector', title: 'Collector', detail: 'Unlimited scans, collection value, price alerts', price: '$4.99', per: 'per month' },
  { key: 'founder', title: 'Founder lifetime', detail: 'Collector for life. First 50 buyers only', price: '$79', per: 'once' },
];

export default function PaywallScreen() {
  const app = useAppState();
  const [choice, setChoice] = useState<Choice>('collector');
  const outOfScans = !app.unlimited && app.freeScansLeft === 0;

  const confirm = () => {
    if (choice === 'daypass') app.buyDayPass();
    else app.setPlan(choice as Plan);
    router.back();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 16 }}>
        <View style={{ alignItems: 'flex-end' }}>
          <IconButton icon="close" label="Close" onPress={() => router.back()} />
        </View>
        <View style={{ alignItems: 'center', paddingHorizontal: 8 }}>
          <View style={styles.badge}><Icon name="scan" size={32} color={colors.accent} /></View>
          <Text style={styles.title} accessibilityRole="header">{outOfScans ? "You've used today's 5 free scans" : 'Scan without limits'}</Text>
          <Text style={styles.subtitle}>{outOfScans ? 'Free scans reset at midnight. Keep scanning now:' : 'Pick what fits how you collect:'}</Text>
        </View>

        <View style={{ gap: 10, marginTop: 22 }}>
          {OPTIONS.map((o) => {
            const on = choice === o.key;
            return (
              <Pressable
                key={o.key}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                onPress={() => setChoice(o.key)}
                style={[styles.option, on && styles.optionOn]}
              >
                {o.key === 'collector' ? <View style={styles.popular}><Text style={styles.popularText}>MOST POPULAR</Text></View> : null}
                <View style={[styles.radio, on && styles.radioOn]} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 15, fontWeight: '700' }}>{o.title}</Text>
                  <Text style={{ color: on ? colors.textSoft : colors.textMuted, fontSize: 12, marginTop: 2 }}>{o.detail}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700' }}>{o.price}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 11 }}>{o.per}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.note}>Collector is also $34.99 a year, about 41% less than monthly</Text>

        <View style={{ marginTop: 'auto', gap: 8, paddingTop: 24 }}>
          <Button label={`Continue with ${OPTIONS.find((o) => o.key === choice)!.title}`} onPress={confirm} />
          <Button
            label="Watch a short ad for 1 more scan"
            variant="ghost"
            onPress={() => Alert.alert('Rewarded ads', 'Not set up yet. Add an ad network SDK to enable this.')}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  badge: { width: 64, height: 64, borderRadius: 20, backgroundColor: colors.accentWash, alignItems: 'center', justifyContent: 'center' },
  title: { marginTop: 16, color: colors.text, fontSize: 26, fontWeight: '700', textAlign: 'center', letterSpacing: -0.5 },
  subtitle: { marginTop: 8, color: colors.textMuted, fontSize: 14, textAlign: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  optionOn: { backgroundColor: colors.accentCard, borderWidth: 2, borderColor: colors.accent },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#5A5E6A' },
  radioOn: { borderWidth: 7, borderColor: colors.accent },
  popular: { position: 'absolute', top: -10, right: 16, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.accent },
  popularText: { color: colors.onAccent, fontSize: 11, fontWeight: '700' },
  note: { marginTop: 10, textAlign: 'center', fontSize: 12, color: colors.textMuted },
});

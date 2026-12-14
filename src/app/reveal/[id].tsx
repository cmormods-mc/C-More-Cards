// Reveal screen. How loud it is depends on the card's value tier:
// bulk is quiet, nice pull glows, a hit gets a holo shine, a big hit adds
// confetti and a strong haptic.

import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon } from '../../components/Icon';
import { Button, CardArt, IconButton, Pill } from '../../components/ui';
import { bestPrice, displayImage, type CardRecord } from '../../data/types';
import { formatUsd, tierFor } from '../../pricing/tiers';
import { closePrintings, displayName, printingLabel } from '../../recognition/printings';
import { useAppState } from '../../state/AppState';
import { colors } from '../../theme';

const CONFETTI = [
  { x: -150, y: -120, c: colors.accent, r: -24 },
  { x: -168, y: -10, c: '#60A5FA', r: 0 },
  { x: -120, y: 110, c: '#F472B6', r: 30 },
  { x: -70, y: -150, c: '#4ADE80', r: 0 },
  { x: 140, y: -130, c: '#60A5FA', r: -40 },
  { x: 160, y: -20, c: colors.accent, r: 18 },
  { x: 128, y: 96, c: '#F472B6', r: 0 },
  { x: 80, y: 150, c: '#4ADE80', r: 12 },
];

/** "up 12% in 30 days", falling back to the 7-day change while history is short. */
function trendLabel(trend: CardRecord['trend']): { text: string; up: boolean } | null {
  if (!trend) return null;
  const [change, days] = trend.d30 != null ? [trend.d30, 30] : trend.d7 != null ? [trend.d7, 7] : [null, 0];
  if (change == null || Math.abs(change) < 1) return null;
  return { text: `${change > 0 ? 'up' : 'down'} ${Math.round(Math.abs(change))}% in ${days} days`, up: change > 0 };
}

export default function RevealScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const app = useAppState();
  const [showAlternatives, setShowAlternatives] = useState(false);

  const match = app.lastMatches.find((m) => String(m.card.id) === id) ?? app.lastMatches[0];
  const card = match?.card;
  const price = card ? bestPrice(card) : null;
  const tier = tierFor(price);
  const loud = tier.key === 'hit' || tier.key === 'big';
  const motion = !app.reduceMotion;

  // Price counts up over half a second.
  const count = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(motion ? 0 : price ?? 0);
  useEffect(() => {
    if (price == null) return;
    if (!motion) return setShown(price);
    const sub = count.addListener(({ value }) => setShown(value));
    count.setValue(0);
    Animated.timing(count, { toValue: price, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => count.removeListener(sub);
  }, [price, motion, count]);

  // Holo shine sweeps across the card for hits and big hits.
  const shine = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!loud || !motion) return;
    const loop = Animated.loop(Animated.timing(shine, { toValue: 1, duration: 2600, easing: Easing.inOut(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [loud, motion, shine]);

  const burst = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (tier.key === 'big') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (motion) Animated.spring(burst, { toValue: 1, friction: 5, useNativeDriver: true }).start();
      else burst.setValue(1);
    } else if (tier.key === 'hit') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
  }, [tier.key, motion, burst]);

  const printings = useMemo(() => closePrintings(app.lastMatches), [app.lastMatches]);
  // "Not this card?" lists the other matches that aren't already offered as printings.
  const alternatives = useMemo(
    () => app.lastMatches.filter((m) => m.card.id !== card?.id && !(printings.length > 1 && printings.includes(m))),
    [app.lastMatches, card?.id, printings],
  );

  if (!card) {
    return (
      <SafeAreaView style={[styles.screen, { alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
        <Text style={styles.name}>No scan to show</Text>
        <Button label="Back to scanner" onPress={() => router.back()} style={{ marginTop: 20, alignSelf: 'stretch' }} />
      </SafeAreaView>
    );
  }

  const cardWidth = tier.key === 'bulk' ? 160 : tier.key === 'nice' ? 186 : 210;
  const priceColor = tier.key === 'bulk' ? colors.textSoft : tier.key === 'nice' ? colors.text : tier.color;
  const priceSize = tier.key === 'bulk' ? 40 : tier.key === 'nice' ? 48 : tier.key === 'hit' ? 54 : 60;

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <IconButton icon="back" label="Back to scanner" onPress={() => router.back()} />
        <Pill text={tier.badge} color={tier.color} textColor={tier.onColor} />
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
        <View style={styles.stage}>
          {tier.key === 'big'
            ? CONFETTI.map((p, i) => (
                <Animated.View
                  key={i}
                  accessibilityElementsHidden
                  style={[
                    styles.confetti,
                    { backgroundColor: p.c, transform: [{ translateX: Animated.multiply(burst, p.x) }, { translateY: Animated.multiply(burst, p.y) }, { rotate: `${p.r}deg` }] },
                  ]}
                />
              ))
            : null}
          <View style={{ transform: [{ rotate: loud ? '-3deg' : '0deg' }], opacity: tier.key === 'bulk' ? 0.9 : 1 }}>
            <CardArt uri={displayImage(card)} width={cardWidth} glow={tier.key === 'bulk' ? undefined : tier.color} />
            {loud && motion ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.shine,
                  { transform: [{ translateX: shine.interpolate({ inputRange: [0, 0.6, 1], outputRange: [-cardWidth, cardWidth * 1.2, cardWidth * 1.2] }) }, { rotate: '15deg' }] },
                ]}
              />
            ) : null}
          </View>
        </View>

        <View style={styles.details}>
          <Text style={[styles.price, { color: priceColor, fontSize: priceSize }]} accessibilityLabel={price == null ? 'No price yet' : `Market price ${formatUsd(price)}`}>
            {price == null ? '—' : formatUsd(shown)}
          </Text>
          <Text style={styles.meta}>
            Market price{Object.keys(card.prices).length > 1 ? ` · ${Object.entries(card.prices).sort((a, b) => b[1] - a[1])[0][0]}` : ''}
            {trendLabel(card.trend) ? (
              <Text style={{ color: trendLabel(card.trend)!.up ? colors.positive : colors.textSoft, fontWeight: '600' }}> · {trendLabel(card.trend)!.text}</Text>
            ) : null}
          </Text>
          <Text style={styles.name} accessibilityRole="header">{displayName(card)}</Text>
          <Text style={styles.set}>{[card.set, card.number, card.rarity].filter(Boolean).join(' · ')}</Text>
          {printings.length > 1 ? (
            <View style={styles.printings} accessibilityRole="radiogroup" accessibilityLabel="Which printing is it?">
              <Text style={styles.printingsTitle}>Which printing is it?</Text>
              {printings.map((p) => {
                const selected = p.card.id === card.id;
                const price = bestPrice(p.card);
                return (
                  <Pressable
                    key={p.card.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    onPress={() => {
                      if (selected) return;
                      app.correctLastScan(p.card);
                      router.replace(`/reveal/${p.card.id}`);
                    }}
                    style={[styles.printing, selected && { borderColor: tier.key === 'bulk' ? colors.textSoft : tier.color }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.text, fontWeight: '600' }}>{printingLabel(p.card.name)}</Text>
                      <Text style={{ color: colors.textMuted, fontSize: 12 }}>{[p.card.set, p.card.number].filter(Boolean).join(' · ')}</Text>
                    </View>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>{price == null ? '—' : formatUsd(price)}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          <View style={styles.matchRow}>
            <View style={styles.matchChip}>
              <Icon name="check" size={14} color={colors.positive} />
              <Text style={styles.matchText}>{Math.round(match.confidence * 100)}% match</Text>
            </View>
            {alternatives.length ? (
              <Pressable accessibilityRole="button" onPress={() => setShowAlternatives((v) => !v)} hitSlop={8}>
                <Text style={[styles.link, { color: tier.key === 'bulk' ? colors.textSoft : tier.color }]}>Not this card?</Text>
              </Pressable>
            ) : null}
          </View>
          {showAlternatives
            ? alternatives.map((alt) => (
                <Pressable key={alt.card.id} accessibilityRole="button" onPress={() => router.replace(`/reveal/${alt.card.id}`)} style={styles.altRow}>
                  <CardArt uri={displayImage(alt.card)} width={32} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '600' }}>{displayName(alt.card)}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 12 }}>{alt.card.set}</Text>
                  </View>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{bestPrice(alt.card) == null ? '—' : formatUsd(bestPrice(alt.card)!)}</Text>
                </Pressable>
              ))
            : null}
        </View>

        <View style={styles.actions}>
          {tier.key === 'bulk' ? (
            <Text style={[styles.meta, { textAlign: 'center' }]}>Bulk card. Keep sorting.</Text>
          ) : null}
          <Button
            label="Add to collection"
            color={tier.key === 'bulk' ? colors.text : tier.color}
            textColor={tier.key === 'bulk' ? colors.background : tier.onColor}
            onPress={() => {
              app.addToCollection(card);
              router.back();
            }}
          />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="See live listings" variant="secondary" style={{ flex: 1, height: 48 }} onPress={() => Linking.openURL(card.url)} />
            <Button label="Next card" variant="secondary" style={{ flex: 1, height: 48 }} onPress={() => router.back()} />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 8 },
  stage: { height: 330, alignItems: 'center', justifyContent: 'center' },
  confetti: { position: 'absolute', width: 10, height: 16, borderRadius: 2 },
  shine: { position: 'absolute', top: -40, bottom: -40, width: 70, backgroundColor: 'rgba(255,255,255,0.35)' },
  details: { alignItems: 'center', paddingHorizontal: 24 },
  price: { fontWeight: '700', letterSpacing: -1.5 },
  meta: { marginTop: 8, fontSize: 13, color: colors.textMuted },
  name: { marginTop: 18, fontSize: 22, fontWeight: '700', color: colors.text, textAlign: 'center' },
  set: { marginTop: 4, fontSize: 14, color: colors.textSoft, textAlign: 'center' },
  matchRow: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  printings: { marginTop: 16, alignSelf: 'stretch', gap: 8 },
  printingsTitle: { color: colors.textSoft, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  printing: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border },
  matchChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: colors.surfaceRaised },
  matchText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  link: { fontSize: 13, fontWeight: '600' },
  altRow: { marginTop: 10, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 14, backgroundColor: colors.surface },
  actions: { marginTop: 'auto', padding: 16, paddingBottom: 24, gap: 10 },
});

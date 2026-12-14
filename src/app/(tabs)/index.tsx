// Scan screen: camera preview with the card guide frame. Tap the frame or the
// shutter to scan; the best match opens the reveal screen.

import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/ui';
import { loadCards } from '../../data/catalog';
import type { CardRecord } from '../../data/types';
import { readPhoto } from '../../recognition/capture';
import { frameInPhoto, guideFrameInView } from '../../recognition/frame';
import { searchPhoto } from '../../recognition/search';
import { decide, MAX_ACCEPT_DISTANCE } from '../../recognition/accept';
import { closePrintings } from '../../recognition/printings';
import { formatUsd } from '../../pricing/tiers';
import { FREE_SCANS_PER_DAY, useAppState } from '../../state/AppState';
import { colors, radius, type } from '../../theme';

type Status = 'idle' | 'scanning' | 'nomatch';

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [view, setView] = useState({ width: 0, height: 0 });
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [cards, setCards] = useState<CardRecord[]>([]);
  const [indexNote, setIndexNote] = useState('Loading prices…');
  const app = useAppState();

  useEffect(() => {
    loadCards(app.games).then(({ cards, errors }) => {
      setCards(cards);
      // A game whose list isn't published yet (e.g. only Riftbound built so
      // far) shouldn't hide the cards that did load.
      setIndexNote(cards.length ? `${cards.length.toLocaleString()} cards loaded` : errors[0] ?? 'No card data yet');
    });
  }, [app.games]);

  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (app.reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.35, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, app.reduceMotion]);

  const frame = view.width ? guideFrameInView(view) : null;

  const scan = useCallback(async () => {
    if (!camera.current || !ready || !frame || status === 'scanning') return;
    if (!app.spendScan()) {
      router.push('/paywall');
      return;
    }
    setStatus('scanning');
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.7 });
      const rect = frameInPhoto(view, { width: photo.width, height: photo.height }, frame);
      const framed = await readPhoto(photo.uri, photo.width, photo.height, rect);
      const started = Date.now();
      // Ask for a few extra so other printings of the best card are included.
      const closest = searchPhoto(framed, cards, 12, Infinity);
      const decision = decide(closest);
      if (__DEV__) {
        console.log(
          `[scan] ${cards.length} cards, ${Date.now() - started} ms, ${decision.accepted ? 'ACCEPTED' : 'no match'} (gap ${decision.gap}), closest: ${closest.slice(0, 4).map((m) => `${m.card.name} (${m.distance})`).join(' | ')}`,
        );
      }
      if (!decision.accepted) {
        setStatus('nomatch');
        return;
      }
      // Best match and its close printings first, then the next few cards for "Not this card?".
      const printings = closePrintings(closest);
      const others = closest.filter((m) => m.distance <= MAX_ACCEPT_DISTANCE && !printings.includes(m)).slice(0, 3);
      const matches = [...printings, ...others];
      app.setLastMatches(matches);
      if (app.session) app.logToSession(matches[0].card);
      setStatus('idle');
      router.push(`/reveal/${matches[0].card.id}`);
    } catch (error) {
      console.warn(error);
      setStatus('nomatch');
    }
  }, [ready, frame, status, app, view, cards]);

  const onLayout = (e: LayoutChangeEvent) => setView(e.nativeEvent.layout);
  const sessionTotal = app.session?.scans.reduce((sum, s) => sum + (s.price ?? 0), 0) ?? 0;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Text style={type.title} accessibilityRole="header">Scan</Text>
        {app.unlimited ? (
          <View style={styles.chip}><Text style={styles.chipText}>Unlimited scans</Text></View>
        ) : (
          <View style={styles.chip}>
            <Text style={styles.chipText}>
              <Text style={{ color: colors.accent, fontWeight: '700' }}>{app.freeScansLeft}</Text> of {FREE_SCANS_PER_DAY} free scans left
            </Text>
          </View>
        )}
      </View>

      {app.session ? (
        <Pressable accessibilityRole="button" onPress={() => router.navigate('/show')} style={styles.sessionBar}>
          <Animated.View style={[styles.dot, { opacity: pulse }]} />
          <Text style={styles.sessionText}>Show Mode on · {app.session.scans.length} cards · {formatUsd(sessionTotal)}</Text>
        </Pressable>
      ) : null}

      <View style={styles.cameraBox} onLayout={onLayout}>
        {!permission ? (
          <ActivityIndicator color={colors.accent} />
        ) : !permission.granted ? (
          <View style={styles.permission}>
            <Text style={[type.heading, { textAlign: 'center' }]}>Camera access needed</Text>
            <Text style={[type.small, { textAlign: 'center', marginTop: 8 }]}>Quickdraw uses the camera to read your cards. Photos stay on your phone.</Text>
            <Button label="Allow camera" onPress={requestPermission} style={{ marginTop: 20, alignSelf: 'stretch' }} />
          </View>
        ) : (
          <>
            <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" onCameraReady={() => setReady(true)} />
            {frame ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Scan the card in the frame"
                onPress={scan}
                style={[styles.frame, { left: frame.x, top: frame.y, width: frame.width, height: frame.height }]}
              >
                <View style={[styles.corner, { left: 0, top: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 14 }]} />
                <View style={[styles.corner, { right: 0, top: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 14 }]} />
                <View style={[styles.corner, { left: 0, bottom: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 14 }]} />
                <View style={[styles.corner, { right: 0, bottom: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 14 }]} />
              </Pressable>
            ) : null}
            <View style={styles.statusPill}>
              {status === 'scanning' ? <ActivityIndicator size="small" color={colors.accent} /> : <Animated.View style={[styles.dot, { opacity: pulse }]} />}
              <Text style={styles.statusText}>
                {status === 'scanning' ? 'Reading card…' : status === 'nomatch' ? 'No match. Try flatter, brighter light' : 'Line the card up in the frame, then tap'}
              </Text>
            </View>
            <Text style={styles.indexNote}>{indexNote}</Text>
          </>
        )}
      </View>

      {!app.unlimited ? (
        <View style={styles.banner}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontSize: 14, fontWeight: '600' }}>Heading to a card show?</Text>
            <Text style={[type.small, { marginTop: 2 }]}>Unlimited scans for 24 hours</Text>
          </View>
          <Button label="Day Pass $2.99" onPress={() => router.push('/paywall')} style={{ height: 44, borderRadius: 12 }} />
        </View>
      ) : (
        <View style={{ height: 12 }} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.surfaceRaised },
  chipText: { fontSize: 13, color: colors.textSoft },
  sessionBar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.accentCard, borderWidth: 1, borderColor: colors.accentBorder },
  sessionText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  cameraBox: { flex: 1, marginHorizontal: 16, borderRadius: 28, overflow: 'hidden', backgroundColor: '#14161C', alignItems: 'center', justifyContent: 'center' },
  permission: { padding: 28 },
  frame: { position: 'absolute' },
  corner: { position: 'absolute', width: 34, height: 34, borderColor: colors.accent },
  statusPill: { position: 'absolute', bottom: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: 'rgba(11,12,16,0.85)' },
  statusText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent },
  indexNote: { position: 'absolute', bottom: 16, fontSize: 12, color: colors.textMuted, paddingHorizontal: 16, textAlign: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, margin: 16, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surfaceRaised },
});

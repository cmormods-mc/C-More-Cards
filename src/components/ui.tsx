import { Image } from 'react-native';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius } from '../theme';
import { Icon, type IconName } from './Icon';

type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export function Button({
  label,
  onPress,
  variant = 'primary',
  color = colors.accent,
  textColor = colors.onAccent,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  color?: string;
  textColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' && { backgroundColor: color },
        variant === 'secondary' && styles.secondary,
        variant === 'ghost' && styles.ghost,
        pressed && { opacity: 0.8 },
        style,
      ]}
    >
      <Text style={[styles.buttonText, { color: variant === 'primary' ? textColor : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton} hitSlop={6}>
      <Icon name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

export function Pill({ text, color, textColor }: { text: string; color: string; textColor: string }) {
  return (
    <View style={[styles.pill, { backgroundColor: color }]}>
      <Text style={[styles.pillText, { color: textColor }]}>{text}</Text>
    </View>
  );
}

/** Card art from the index, or a tinted placeholder while it loads or when there is none. */
export function CardArt({ uri, width, glow, style }: { uri?: string; width: number; glow?: string; style?: StyleProp<ViewStyle> }) {
  const height = width * 1.4;
  return (
    <View
      style={[
        { width, height, borderRadius: width * 0.07, backgroundColor: colors.surfaceRaised, overflow: 'hidden' },
        glow ? { borderWidth: 2, borderColor: glow, shadowColor: glow, shadowOpacity: 0.6, shadowRadius: 24, shadowOffset: { width: 0, height: 0 } } : null,
        style,
      ]}
    >
      {uri ? <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  ghost: { backgroundColor: 'transparent' },
  buttonText: { fontSize: 16, fontWeight: '700' },
  iconButton: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  pillText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5 },
});

export { radius };

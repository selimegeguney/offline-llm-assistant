import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useInkToggle } from './InkTransition';
import { fonts, radius, useTheme } from './theme';

export type IconName = keyof typeof Ionicons.glyphMap;

export const tap = () => Haptics.selectionAsync().catch(() => {});

// ---------- Typography ----------

type Weight = 'regular' | 'medium' | 'semibold' | 'bold';

export function T({
  children,
  size = 15,
  weight = 'regular',
  color,
  muted,
  faint,
  serif,
  number,
  italic,
  style,
  numberOfLines,
  selectable,
}: {
  children: ReactNode;
  size?: number;
  weight?: Weight;
  color?: string;
  muted?: boolean;
  faint?: boolean;
  /** display typeface for titles (note titles, model names) */
  serif?: boolean;
  /** display typeface for large figures */
  number?: boolean;
  /** with serif/number: the accent face (italic where the typeface has one) */
  italic?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  selectable?: boolean;
}) {
  const { c, type } = useTheme();
  const display = serif || number;
  const fontFamily = !display ? fonts[weight] : italic ? type.accent : number ? type.number : type.item;
  const fontSize = !display ? size : Math.round(size * (number && !italic ? type.numberScale : type.scale));
  return (
    <Text
      numberOfLines={numberOfLines}
      selectable={selectable}
      style={[
        {
          fontFamily,
          fontSize,
          lineHeight: display ? fontSize * type.lineHeight : size * 1.42,
          color: color ?? (faint ? c.textFaint : muted ? c.textMuted : c.text),
          letterSpacing: display ? (number && !italic ? type.numberTracking : type.tracking) * (fontSize / 40) : 0,
        },
        style,
      ]}
    >
      {number && !italic ? tightPunctuation(children, type.display) : children}
    </Text>
  );
}

/**
 * In a monospace figure font the "." and "," are as wide as a digit, which makes
 * "14.18" read as "14 . 18". Render separators in the proportional display face.
 */
function tightPunctuation(children: ReactNode, font: string): ReactNode {
  const parts = Array.isArray(children) ? children : [children];
  return parts.map((part, i) =>
    typeof part === 'string'
      ? part.split(/([.,])/).map((s, j) =>
          s === '.' || s === ',' ? (
            <Text key={`${i}-${j}`} style={{ fontFamily: font }}>
              {s}
            </Text>
          ) : (
            s
          ),
        )
      : part,
  );
}

/** Serif headline; words wrapped in *asterisks* become orange italics. */
export function Headline({ text, size = 40, style }: { text: string; size?: number; style?: StyleProp<TextStyle> }) {
  const { c, type } = useTheme();
  const parts = text.split(/(\*[^*]+\*)/g).filter(Boolean);
  const fs = Math.round(size * type.scale);
  return (
    <Text style={[{ fontFamily: type.display, fontSize: fs, lineHeight: fs * type.lineHeight, color: c.text, letterSpacing: type.tracking * (fs / 40) * 1.5 }, style]}>
      {parts.map((p, i) =>
        p.startsWith('*') ? (
          <Text key={i} style={{ fontFamily: type.accent, color: c.accent }}>
            {p.slice(1, -1)}
          </Text>
        ) : (
          p
        ),
      )}
    </Text>
  );
}

/** Small uppercase label, e.g. "02 — NOTES". */
export function Eyebrow({ children, color, style }: { children: string; color?: string; style?: StyleProp<TextStyle> }) {
  const { c } = useTheme();
  return (
    <Text style={[{ fontFamily: fonts.medium, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', color: color ?? c.textMuted }, style]}>
      {children}
    </Text>
  );
}

/** Editorial page header: eyebrow + serif headline. */
export function PageHeader({ eyebrow, title, right }: { eyebrow: string; title: string; right?: ReactNode }) {
  return (
    <View style={{ gap: 10, paddingTop: 6, paddingBottom: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Eyebrow>{eyebrow}</Eyebrow>
        {right}
      </View>
      <Headline text={title} size={42} />
    </View>
  );
}

// ---------- Layout ----------

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }, style]} />;
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[{ backgroundColor: c.surface, borderRadius: radius.lg, padding: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }, style]}>
      {children}
    </View>
  );
}

export function SectionTitle({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, marginBottom: 4 }}>
      <Eyebrow>{children}</Eyebrow>
      {right}
    </View>
  );
}

// ---------- Controls ----------

type ButtonProps = {
  title: string;
  onPress: () => void;
  icon?: IconName;
  iconRight?: IconName;
  variant?: 'primary' | 'outline' | 'accent' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, onPress, icon, iconRight, variant = 'primary', disabled, loading, small, style }: ButtonProps) {
  const { c } = useTheme();
  const p = {
    primary: { bg: c.primary, fg: c.onPrimary, border: c.primary },
    accent: { bg: c.accent, fg: '#FFFFFF', border: c.accent },
    outline: { bg: 'transparent', fg: c.text, border: c.text },
    danger: { bg: 'transparent', fg: c.danger, border: c.danger },
    ghost: { bg: 'transparent', fg: c.text, border: 'transparent' },
  }[variant];
  return (
    <Pressable
      onPress={() => (tap(), onPress())}
      disabled={disabled || loading}
      style={({ pressed }) => [
        {
          backgroundColor: p.bg,
          borderColor: p.border,
          borderWidth: 1,
          borderRadius: radius.pill,
          paddingHorizontal: small ? 14 : 22,
          paddingVertical: small ? 7 : 13,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 7,
          opacity: disabled ? 0.35 : pressed ? 0.75 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={p.fg} size="small" /> : icon && <Ionicons name={icon} size={small ? 14 : 17} color={p.fg} />}
      <Text style={{ color: p.fg, fontFamily: fonts.semibold, fontSize: small ? 13 : 15 }}>{title}</Text>
      {iconRight && <Ionicons name={iconRight} size={small ? 14 : 17} color={p.fg} />}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, filled }: { icon: IconName; onPress: (e: GestureResponderEvent) => void; filled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      hitSlop={8}
      onPress={(e) => (tap(), onPress(e))}
      style={({ pressed }) => ({
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
        backgroundColor: filled ? c.primary : c.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name={icon} size={18} color={filled ? c.onPrimary : c.text} />
    </Pressable>
  );
}

/** Sun/moon button that flips the theme with the ink-spread transition. */
export function ThemeToggle() {
  const { isDark } = useTheme();
  const toggle = useInkToggle();
  // The ink spreads from the exact point the user tapped.
  return <IconButton icon={isDark ? 'sunny-outline' : 'moon-outline'} onPress={(e) => toggle(e.nativeEvent.pageX, e.nativeEvent.pageY)} />;
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName }) {
  const { c } = useTheme();
  const fg = selected ? c.onPrimary : c.text;
  return (
    <Pressable
      onPress={onPress && (() => (tap(), onPress()))}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: selected ? c.primary : c.border,
        backgroundColor: selected ? c.primary : 'transparent',
      }}
    >
      {icon && <Ionicons name={icon} size={14} color={fg} />}
      <Text style={{ fontSize: 13, fontFamily: fonts.medium, color: fg }}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, color, solid }: { label: string; color?: string; solid?: boolean }) {
  const { c } = useTheme();
  const col = color ?? c.text;
  return (
    <View style={{ borderWidth: 1, borderColor: col, backgroundColor: solid ? col : 'transparent', borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 1 }}>
      <Text style={{ color: solid ? c.onPrimary : col, fontSize: 10.5, fontFamily: fonts.semibold, letterSpacing: 0.6 }}>{label}</Text>
    </View>
  );
}

export function ProgressLine({ value, color, height = 3 }: { value: number; color?: string; height?: number }) {
  const { c } = useTheme();
  return (
    <View style={{ height, borderRadius: height, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
      <View style={{ height, width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: color ?? c.accent, borderRadius: height }} />
    </View>
  );
}

export function StatusDot({ color, size = 7 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

// ---------- Art ----------

/** Geometric mark per model family (orange disc, ink half-disc, …). */
export function FamilyMark({ family, size = 40 }: { family: string; size?: number }) {
  const { c } = useTheme();
  const s = size * 0.56;
  const shape = (() => {
    switch (family) {
      case 'Qwen':
        return <View style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: c.accent }} />;
      case 'Llama':
        return (
          <View style={{ width: s, height: s, justifyContent: 'flex-end' }}>
            <View style={{ width: s, height: s / 2, borderTopLeftRadius: s / 2, borderTopRightRadius: s / 2, backgroundColor: c.text }} />
          </View>
        );
      case 'Gemma':
        return <View style={{ width: s * 0.74, height: s * 0.74, backgroundColor: c.text, transform: [{ rotate: '45deg' }] }} />;
      case 'Phi':
        return <View style={{ width: s, height: s, borderRadius: s / 2, borderWidth: s * 0.16, borderColor: c.accent }} />;
      default:
        return <View style={{ width: s * 0.8, height: s * 0.8, backgroundColor: c.textMuted }} />;
    }
  })();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
      {shape}
    </View>
  );
}

/** Hero composition: orange sun rising over an ink half-disc on a paper tile. */
export function HeroArt({ size = 150 }: { size?: number }) {
  const { c } = useTheme();
  const [rise] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(rise, { toValue: 1, duration: 900, useNativeDriver: true }).start();
  }, [rise]);
  const sun = size * 0.5;
  const hill = size * 1.5;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.16, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
      {/* sun, half-set behind the horizon */}
      <Animated.View
        style={{
          position: 'absolute',
          left: size * 0.38,
          top: size * 0.3,
          width: sun,
          height: sun,
          borderRadius: sun / 2,
          backgroundColor: c.accent,
          transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [size * 0.35, 0] }) }],
        }}
      />
      {/* wide ink hill as the horizon */}
      <View
        style={{
          position: 'absolute',
          left: -size * 0.55,
          top: size * 0.62,
          width: hill,
          height: hill,
          borderRadius: hill / 2,
          backgroundColor: c.text,
        }}
      />
      {/* thin horizon line */}
      <View style={{ position: 'absolute', left: size * 0.12, right: size * 0.12, top: size * 0.2, height: 1, backgroundColor: c.border }} />
    </View>
  );
}

/** Three pulsing dots shown while the model is thinking. */
export function TypingDots() {
  const { c } = useTheme();
  const [anims] = useState(() => [0, 1, 2].map(() => new Animated.Value(0.25)));
  useEffect(() => {
    const loops = anims.map((a, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(a, { toValue: 1, duration: 350, useNativeDriver: true }),
          Animated.timing(a, { toValue: 0.25, duration: 350, useNativeDriver: true }),
          Animated.delay((2 - i) * 150),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [anims]);
  return (
    <View style={{ flexDirection: 'row', gap: 6, paddingVertical: 8 }}>
      {anims.map((a, i) => (
        <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: i === 1 ? c.accent : c.text, opacity: a }} />
      ))}
    </View>
  );
}

export function EmptyState({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20, gap: 14 }}>
      <HeroArt size={120} />
      <Headline text={title} size={30} style={{ textAlign: 'center', marginTop: 6 }} />
      {subtitle && (
        <T muted style={{ textAlign: 'center' }}>
          {subtitle}
        </T>
      )}
      {children}
    </View>
  );
}

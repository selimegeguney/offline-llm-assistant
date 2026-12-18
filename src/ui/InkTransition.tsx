import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { palettes, useTheme } from './theme';

// Theme switch that spreads like an ink blot from the tapped point:
// a main disc plus a few offset "satellite" discs grow in the new
// background colour, the theme flips underneath, then the ink fades away.

type Blob = { x: number; y: number; size: number; delay: number; anim: Animated.Value };
type Run = { color: string; blobs: Blob[]; opacity: Animated.Value };

const Ctx = createContext<((x: number, y: number) => void) | null>(null);

function rand(seed: number) {
  const s = Math.sin(seed * 9301 + 49297) * 233280;
  return s - Math.floor(s);
}

export function InkTransitionProvider({ children }: { children: ReactNode }) {
  const { isDark, setMode } = useTheme();
  const { width, height } = useWindowDimensions();
  const [run, setRun] = useState<Run | null>(null);
  const busy = useRef(false);

  const toggle = useCallback(
    (x: number, y: number) => {
      if (busy.current) return;
      busy.current = true;
      const target = isDark ? 'light' : 'dark';
      const color = palettes[target].bg;
      const R = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
      const seed = Date.now() % 1000;

      const blobs: Blob[] = [{ x, y, size: R * 2.1, delay: 0, anim: new Animated.Value(0) }];
      // Satellites make the edge irregular, like ink soaking into paper.
      for (let i = 0; i < 9; i++) {
        const angle = rand(seed + i) * Math.PI * 2;
        const dist = R * (0.12 + rand(seed + i * 3) * 0.32);
        blobs.push({
          x: x + Math.cos(angle) * dist,
          y: y + Math.sin(angle) * dist,
          size: R * (0.4 + rand(seed + i * 7) * 0.5),
          delay: 40 + rand(seed + i * 11) * 220,
          anim: new Animated.Value(0),
        });
      }
      const opacity = new Animated.Value(1);
      setRun({ color, blobs, opacity });

      const grow = blobs.map((b, i) =>
        Animated.timing(b.anim, {
          toValue: 1,
          duration: i === 0 ? 720 : 420,
          delay: b.delay,
          easing: i === 0 ? Easing.bezier(0.55, 0, 0.25, 1) : Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      );
      Animated.parallel(grow).start(() => {
        setMode(target);
        // Let the new theme render under the ink before revealing it.
        requestAnimationFrame(() =>
          Animated.timing(opacity, { toValue: 0, duration: 280, useNativeDriver: true }).start(() => {
            setRun(null);
            busy.current = false;
          }),
        );
      });
    },
    [isDark, setMode, width, height],
  );

  return (
    <Ctx.Provider value={toggle}>
      <View style={{ flex: 1 }}>
        {children}
        {run && (
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: run.opacity }]}>
            {run.blobs.map((b, i) => (
              <Animated.View
                key={i}
                style={{
                  position: 'absolute',
                  left: b.x - b.size / 2,
                  top: b.y - b.size / 2,
                  width: b.size,
                  height: b.size,
                  borderRadius: b.size / 2,
                  backgroundColor: run.color,
                  transform: [{ scale: b.anim }],
                }}
              />
            ))}
          </Animated.View>
        )}
      </View>
    </Ctx.Provider>
  );
}

export function useInkToggle() {
  const fn = useContext(Ctx);
  if (!fn) throw new Error('useInkToggle must be used inside InkTransitionProvider');
  return fn;
}

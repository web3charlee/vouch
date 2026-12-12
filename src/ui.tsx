import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Ellipse, Line, Path, RadialGradient, Stop } from 'react-native-svg';

export const C = { deep: '#0B2D1B', pine: '#173F26', moss: '#4E7A4A', amber: '#D9A652', cream: '#EEF1D6', card: '#FBFCF3', mute: '#5E7561', brick: '#B5452E', line: '#DDE3C4' };
export const VC: any = { CLEAR: C.moss, HOLD: C.amber, STOP: C.brick };

// Fade and rise on mount. Give each screen a key so every change animates.
export function Enter({ children, delay = 0, style }: any) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 450, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, []);
  return <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [26, 0] }) }] }, style]}>{children}</Animated.View>;
}

// Three slanted bars: the Solana motif.
export const Bars = ({ w = 30 }: { w?: number }) => (
  <View style={{ transform: [{ skewX: '-20deg' }], gap: 3 }}>
    {[C.amber, C.cream, C.moss].map((c, i) => <View key={i} style={{ width: w, height: 5, borderRadius: 2, backgroundColor: c, marginLeft: i === 1 ? 6 : 0 }} />)}
  </View>
);

const ICON: any = { home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', send: 'M21 3L3 11l7 3 3 7z', receive: 'M12 4v12m0 0l-5-5m5 5l5-5M5 20h14', activity: 'M12 7v5l3 2' };
export const Icon = ({ name, color, size = 22 }: any) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d={ICON[name]} />{name === 'activity' && <Circle cx="12" cy="12" r="9" />}
  </Svg>
);

// Forest Glow hero: deep green, moss mid, amber glow from the top right. Height animates between screens.
export function Hero({ height, children }: any) {
  return (
    <Animated.View style={{ height, overflow: 'hidden' }}>
      <LinearGradient colors={[C.deep, C.pine, C.moss]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['#D9A652F2', '#D9A65200']} start={{ x: 1, y: 0 }} end={{ x: 0.25, y: 0.75 }} style={StyleSheet.absoluteFill} />
      {children}
    </Animated.View>
  );
}

// Furry mascot: a seeded cloud of fur strokes, a mossy body with an amber rim light, huge glossy googly eyes.
const FUR = (() => {
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const back: any[] = [], skin: any[] = [], col = () => { const q = r(); return q > 0.66 ? '#6E9A66' : q > 0.33 ? '#2F5E36' : '#D9A652'; };
  for (let i = 0; i < 420; i++) { const a = r() * 6.283, d = 0.8 + r() * 0.2, l = 0.04 + r() * 0.1; back.push({ x1: 200 + Math.cos(a) * 190 * d, y1: 170 + Math.sin(a) * 150 * d, x2: 200 + Math.cos(a) * 190 * (d + l), y2: 170 + Math.sin(a) * 150 * (d + l), c: col(), o: 0.4 + r() * 0.5, w: 1.6 + r() * 2.6 }); }
  for (let i = 0; i < 260; i++) { const a = r() * 6.283, d = 0.25 + r() * 0.65, l = 0.05 + r() * 0.07; skin.push({ x1: 200 + Math.cos(a) * 190 * d, y1: 170 + Math.sin(a) * 150 * d, x2: 200 + Math.cos(a) * 190 * (d + l), y2: 170 + Math.sin(a) * 150 * (d + l), c: col(), o: 0.12 + r() * 0.22, w: 1.2 + r() * 1.8 }); }
  return { back, skin };
})();

export function Mascot({ mood, width }: { mood: string; width: number }) {
  const k = width / 400;
  const look = useRef(new Animated.ValueXY()).current, blink = useRef(new Animated.Value(1)).current, pup = useRef(new Animated.Value(1)).current, bob = useRef(new Animated.Value(0)).current, shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([Animated.timing(bob, { toValue: -7, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), Animated.timing(bob, { toValue: 0, duration: 1500, easing: Easing.inOut(Easing.sin), useNativeDriver: true })])).start();
    const t = setInterval(() => Animated.sequence([Animated.timing(blink, { toValue: 0.06, duration: 90, useNativeDriver: true }), Animated.timing(blink, { toValue: 1, duration: 130, useNativeDriver: true })]).start(), 3300);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const to = mood === 'happy' ? { x: 0, y: -12 } : mood === 'worried' ? { x: 14, y: 9 } : { x: 0, y: 0 };
    Animated.spring(look, { toValue: { x: to.x * k, y: to.y * k }, useNativeDriver: true }).start();
    Animated.spring(pup, { toValue: mood === 'alarm' ? 0.5 : mood === 'happy' ? 1.12 : 1, useNativeDriver: true }).start();
    if (mood === 'alarm') Animated.sequence([8, -8, 6, -6, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 55, useNativeDriver: true }))).start();
    let id: any;
    if (mood === 'idle') { const w = () => { Animated.timing(look, { toValue: { x: (Math.random() - 0.5) * 30 * k, y: (Math.random() - 0.5) * 18 * k }, duration: 850, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(); id = setTimeout(w, 1600); }; id = setTimeout(w, 700); }
    return () => clearTimeout(id);
  }, [mood, k]);
  const eye = (cx: number, cy: number, d: number) => (
    <Animated.View style={{ position: 'absolute', left: (cx - d / 2) * k, top: (cy - d / 2) * k, width: d * k, height: d * k, borderRadius: d * k, backgroundColor: '#FBFBF0', borderWidth: 3 * k, borderColor: '#DCE1C2', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', transform: [{ scaleY: blink }] }}>
      <Animated.View style={{ width: d * k * 0.55, height: d * k * 0.55, borderRadius: d * k, backgroundColor: '#04100A', transform: [{ translateX: look.x }, { translateY: look.y }, { scale: pup }] }}>
        <View style={{ position: 'absolute', left: '17%', top: '14%', width: '28%', height: '28%', borderRadius: 99, backgroundColor: '#fff' }} />
        <View style={{ position: 'absolute', right: '18%', bottom: '16%', width: '13%', height: '13%', borderRadius: 99, backgroundColor: '#ffffffb0' }} />
      </Animated.View>
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '42%', backgroundColor: '#0B2D1B12' }} />
    </Animated.View>
  );
  return (
    <Animated.View style={{ width, height: width * 0.85, transform: [{ translateY: bob }, { translateX: shake }] }}>
      <Svg width={width} height={width * 0.85} viewBox="0 0 400 340">
        <Defs>
          <RadialGradient id="b" cx="40%" cy="32%" r="78%"><Stop offset="0" stopColor="#7BA672" /><Stop offset="0.5" stopColor="#4E7A4A" /><Stop offset="1" stopColor="#1B4529" /></RadialGradient>
          <RadialGradient id="g" cx="90%" cy="10%" r="75%"><Stop offset="0" stopColor="#D9A652" stopOpacity="0.9" /><Stop offset="1" stopColor="#D9A652" stopOpacity="0" /></RadialGradient>
        </Defs>
        {FUR.back.map((f: any, i: number) => <Line key={'a' + i} x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} stroke={f.c} strokeOpacity={f.o} strokeWidth={f.w} strokeLinecap="round" />)}
        <Ellipse cx="200" cy="170" rx="190" ry="150" fill="url(#b)" />
        {FUR.skin.map((f: any, i: number) => <Line key={'s' + i} x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} stroke={f.c} strokeOpacity={f.o} strokeWidth={f.w} strokeLinecap="round" />)}
        <Ellipse cx="200" cy="170" rx="190" ry="150" fill="url(#g)" />
        <Path d="M183 226 q17 -11 34 0 q-4 19 -17 23 q-13 -4 -17 -23z" fill="#D9A652" />
        <Path d="M190 232 q10 -5 20 0" stroke="#F4D9A0" strokeWidth="3" fill="none" strokeLinecap="round" />
        <Path d={mood === 'happy' ? 'M170 262 q30 30 60 0' : mood === 'alarm' ? 'M190 266 q10 -12 20 0 q-10 8 -20 0z' : 'M176 264 q24 14 48 0'} stroke="#0B2D1B" strokeWidth="5" fill={mood === 'alarm' ? '#0B2D1B' : 'none'} strokeLinecap="round" />
      </Svg>
      {eye(135, 140, 124)}{eye(268, 158, 140)}
    </Animated.View>
  );
}

export function Pill({ label, onPress, disabled, tone = 'deep' }: any) {
  const sc = useRef(new Animated.Value(1)).current, dark = tone === 'deep';
  return (
    <Pressable disabled={disabled} onPress={onPress} onPressIn={() => Animated.spring(sc, { toValue: 0.96, useNativeDriver: true }).start()} onPressOut={() => Animated.spring(sc, { toValue: 1, useNativeDriver: true }).start()}>
      <Animated.View style={{ opacity: disabled ? 0.45 : 1, transform: [{ scale: sc }] }}>
        <LinearGradient colors={dark ? [C.moss, C.deep] : ['#EBC37A', C.amber]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.pill}>
          <Text style={[s.pillT, { color: dark ? C.cream : C.deep }]}>{label}</Text>
          <View style={[s.arrow, { backgroundColor: dark ? C.cream : C.deep }]}><Text style={{ color: dark ? C.deep : C.cream, fontWeight: '900', fontSize: 18 }}>→</Text></View>
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}

export const Card = ({ children, style }: any) => <View style={[s.card, style]}>{children}</View>;
export const Tag = ({ text, color = C.moss }: any) => <View style={[s.tag, { backgroundColor: color + '24' }]}><Text style={[s.tagT, { color }]}>{text}</Text></View>;
export const Stat = ({ icon, value, label, color = C.amber }: any) => (
  <View style={[s.card, s.stat]}>
    <View style={[s.ic, { backgroundColor: color + '33' }]}><Text style={{ color, fontWeight: '900', fontSize: 13 }}>{icon}</Text></View>
    <Text style={s.sv} numberOfLines={1} adjustsFontSizeToFit>{value}</Text><Text style={s.sl}>{label}</Text>
  </View>
);

// Bar chart that grows in. data: [{ label, v }] with v from 0 to 1.
export function Chart({ data }: { data: { label: string; v: number }[] }) {
  const g = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(g, { toValue: 1, duration: 700, delay: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, []);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 96, gap: 8, marginTop: 10 }}>
      {data.map((d, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center' }}>
          <Animated.View style={{ width: '100%', height: g.interpolate({ inputRange: [0, 1], outputRange: [0, 14 + d.v * 66] }), borderRadius: 10, overflow: 'hidden' }}>
            <LinearGradient colors={[C.amber, C.moss]} style={{ flex: 1 }} />
          </Animated.View>
          <Text style={{ color: C.mute, fontSize: 10, fontWeight: '700', marginTop: 4 }} numberOfLines={1}>{d.label}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  pill: { height: 64, borderRadius: 32, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 28, paddingRight: 9 },
  pillT: { fontSize: 19, fontWeight: '900', letterSpacing: -0.4 },
  arrow: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: 24, padding: 16, marginBottom: 12, elevation: 3, shadowColor: '#0B2D1B', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  tag: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4, marginBottom: 8 },
  tagT: { fontSize: 10, fontWeight: '900', letterSpacing: 1.1, textTransform: 'uppercase' },
  stat: { flex: 1, marginBottom: 0, padding: 14 },
  ic: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  sv: { color: C.deep, fontSize: 22, fontWeight: '900', letterSpacing: -0.8 },
  sl: { color: C.mute, fontSize: 11, fontWeight: '600', marginTop: 1 },
});

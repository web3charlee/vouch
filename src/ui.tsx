import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

export const C = { dark: '#101714', darkCard: '#18211C', light: '#F1F2EE', card: '#FFFFFF', ink: '#111A15', mute: '#7B857F', line: '#E3E5DE', deep: '#0B2D1B', moss: '#4E7A4A', amber: '#D9A652', up: '#1F9D55', down: '#E5484D', onDark: '#F4F6F0', muteDark: '#8A968E' };

// Fade and rise on mount. Give each screen a key so every change animates.
export function Enter({ children, delay = 0, style }: any) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, []);
  return <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) }] }, style]}>{children}</Animated.View>;
}

// Three slanted bars: the Solana motif.
export const Bars = ({ w = 22, dark }: { w?: number; dark?: boolean }) => (
  <View style={{ transform: [{ skewX: '-20deg' }], gap: 3 }}>
    {[C.amber, dark ? C.deep : C.light, C.moss].map((c, i) => <View key={i} style={{ width: w, height: 4, borderRadius: 2, backgroundColor: c, marginLeft: i === 1 ? 5 : 0 }} />)}
  </View>
);

const ICON: any = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', send: 'M21 3L3 11l7 3 3 7z', receive: 'M12 4v12m0 0l-5-5m5 5l5-5M5 20h14', activity: 'M12 7v5l3 2',
  up: 'M7 17L17 7M9 7h8v8', down: 'M17 7L7 17M15 17H7V9', scan: 'M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M4 12h16',
  check: 'M5 12l5 5 9-10', close: 'M6 6l12 12M18 6L6 18', menu: 'M5 9h14M5 15h10', flash: 'M13 3L5 14h6l-1 7 8-11h-6z', paste: 'M9 4h6v3H9zM7 5H5v15h14V5h-2',
};
export const Icon = ({ name, color, size = 22 }: any) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <Path d={ICON[name]} />{name === 'activity' && <Circle cx="12" cy="12" r="9" />}
  </Svg>
);

export function Logo({ uri, label, size = 42 }: any) {
  return uri
    ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#fff' }} />
    : <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#2A352E', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: C.onDark, fontWeight: '800', fontSize: size * 0.4 }}>{(label || '?').slice(0, 1)}</Text></View>;
}

export function Btn({ label, icon, onPress, kind = 'dark', disabled, full }: any) {
  const sc = useRef(new Animated.Value(1)).current, dark = kind === 'dark', amber = kind === 'amber';
  const bg = dark ? C.deep : amber ? C.amber : '#FFFFFF', fg = dark ? '#FFFFFF' : C.ink;
  return (
    <Pressable disabled={disabled} onPress={onPress} onPressIn={() => Animated.spring(sc, { toValue: 0.96, useNativeDriver: true }).start()} onPressOut={() => Animated.spring(sc, { toValue: 1, useNativeDriver: true }).start()} style={full ? { alignSelf: 'stretch' } : undefined}>
      <Animated.View style={{ transform: [{ scale: sc }], opacity: disabled ? 0.4 : 1, backgroundColor: bg, height: full ? 56 : 46, borderRadius: 28, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        {!!icon && <Icon name={icon} color={fg} size={18} />}<Text style={{ color: fg, fontWeight: '700', fontSize: full ? 17 : 15 }}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export const Card = ({ children, style }: any) => <View style={[s.card, style]}>{children}</View>;
export const Cap = ({ children, style }: any) => <Text style={[s.cap, style]}>{children}</Text>;

export function Money({ v, size = 46 }: { v: number | null | undefined; size?: number }) {
  const [i, d] = (v ?? 0).toFixed(2).split('.');
  return <Text style={{ fontSize: size, fontWeight: '800', color: C.ink, letterSpacing: -1.8 }}>${Number(i).toLocaleString('en')}<Text style={{ color: '#A9AFA9' }}>.{d}</Text></Text>;
}

export function StatCard({ icon, color, label, value }: any) {
  return (
    <View style={[s.card, { flex: 1, height: 118, marginBottom: 0, justifyContent: 'space-between' }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Icon name={icon} color={color} size={16} /><Text style={{ color: C.mute, fontSize: 14, fontWeight: '500' }}>{label}</Text></View>
      <Text style={{ color: C.ink, fontSize: 26, fontWeight: '700', letterSpacing: -0.8 }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

// Dark list row, like the transactions list in the reference.
export function Row({ logo, title, sub, right, rightSub, rightColor, onPress }: any) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={s.row}>
      {logo}
      <View style={{ flex: 1 }}><Text style={s.rt} numberOfLines={1}>{title}</Text>{!!sub && <Text style={s.rs} numberOfLines={1}>{sub}</Text>}</View>
      <View style={{ alignItems: 'flex-end' }}><Text style={s.rt}>{right}</Text>{!!rightSub && <Text style={[s.rs, rightColor ? { color: rightColor } : null]}>{rightSub}</Text>}</View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 26, padding: 18, marginBottom: 12 },
  cap: { color: C.mute, fontSize: 15, fontWeight: '500' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  rt: { color: C.onDark, fontSize: 17, fontWeight: '600', letterSpacing: -0.2 },
  rs: { color: C.muteDark, fontSize: 14, marginTop: 2 },
});

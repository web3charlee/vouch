import React, { createContext, useContext, useEffect, useRef } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

// Two material themes. Cards are translucent "glass" over a soft gradient backdrop.
export const LIGHT: any = { dark: false, ink: '#111A15', mute: '#6A756E', glass: 'rgba(255,255,255,0.58)', gborder: 'rgba(255,255,255,0.95)', sheen: 'rgba(255,255,255,0.8)', sep: 'rgba(17,26,21,0.09)', bg: ['#F6F8F3', '#E4ECE2'], primary: '#0B2D1B', nav: 'rgba(255,255,255,0.8)', chip: 'rgba(11,45,27,0.07)', up: '#1F9D55', down: '#E5484D', amber: '#D9A652', moss: '#4E7A4A' };
export const DARK: any = { dark: true, ink: '#F2F5F0', mute: '#9AA69E', glass: 'rgba(255,255,255,0.075)', gborder: 'rgba(255,255,255,0.16)', sheen: 'rgba(255,255,255,0.11)', sep: 'rgba(255,255,255,0.09)', bg: ['#0C1511', '#08100C'], primary: '#2F7A4B', nav: 'rgba(28,40,34,0.85)', chip: 'rgba(255,255,255,0.08)', up: '#34C77B', down: '#FF6B6F', amber: '#D9A652', moss: '#6E9A66' };
export const TCtx = createContext<any>(LIGHT);
export const useT = () => useContext(TCtx);

export function Backdrop() {
  const t = useT();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient colors={t.bg} style={StyleSheet.absoluteFill} />
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="a" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#D9A652" stopOpacity={t.dark ? 0.26 : 0.42} /><Stop offset="1" stopColor="#D9A652" stopOpacity="0" /></RadialGradient>
          <RadialGradient id="m" cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#4E7A4A" stopOpacity={t.dark ? 0.36 : 0.3} /><Stop offset="1" stopColor="#4E7A4A" stopOpacity="0" /></RadialGradient>
        </Defs>
        <Circle cx="90%" cy="5%" r="270" fill="url(#a)" /><Circle cx="4%" cy="48%" r="310" fill="url(#m)" /><Circle cx="95%" cy="90%" r="250" fill="url(#a)" opacity={0.6} />
      </Svg>
    </View>
  );
}

export function Enter({ children, delay = 0, style }: any) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 420, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, []);
  return <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }] }, style]}>{children}</Animated.View>;
}

export const Bars = ({ w = 22 }: { w?: number }) => (
  <View style={{ transform: [{ skewX: '-20deg' }], gap: 3 }}>
    {['#D9A652', '#0B2D1B', '#4E7A4A'].map((c, i) => <View key={i} style={{ width: w, height: 4, borderRadius: 2, backgroundColor: c, marginLeft: i === 1 ? 5 : 0 }} />)}
  </View>
);

const ICON: any = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', send: 'M21 3L3 11l7 3 3 7z', receive: 'M12 4v12m0 0l-5-5m5 5l5-5M5 20h14', activity: 'M12 7v5l3 2',
  up: 'M7 17L17 7M9 7h8v8', down: 'M17 7L7 17M15 17H7V9', scan: 'M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M4 12h16',
  check: 'M5 12l5 5 9-10', close: 'M6 6l12 12M18 6L6 18', flash: 'M13 3L5 14h6l-1 7 8-11h-6z', paste: 'M9 4h6v3H9zM7 5H5v15h14V5h-2',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c1-4 4-6 8-6s7 2 8 6', search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3', chev: 'M9 6l6 6-6 6',
};
export const Icon = ({ name, color, size = 22 }: any) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
    <Path d={ICON[name]} />{name === 'activity' && <Circle cx="12" cy="12" r="9" />}
  </Svg>
);

export function Logo({ uri, label, size = 40 }: any) {
  const t = useT();
  return uri
    ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#fff' }} />
    : <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: t.chip, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: t.ink, fontWeight: '800', fontSize: size * 0.4 }}>{(label || '?').slice(0, 1).toUpperCase()}</Text></View>;
}

// Glass surface: translucent fill, bright hairline edge, soft sheen on top.
export function Glass({ children, style, pad = 16 }: any) {
  const t = useT();
  return (
    <View style={[{ borderRadius: 28, borderCurve: 'continuous', borderWidth: 1, borderColor: t.gborder, backgroundColor: t.glass, overflow: 'hidden', padding: pad, marginBottom: 12 } as any, style]}>
      <LinearGradient pointerEvents="none" colors={[t.sheen, 'rgba(255,255,255,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '60%' }} />
      {children}
    </View>
  );
}

// iOS-style inset grouped list: one glass card, hairline separators.
export function Group({ children, inset = 56 }: any) {
  const t = useT(), kids = React.Children.toArray(children).filter(Boolean);
  return (
    <Glass pad={0} style={{ paddingHorizontal: 16 }}>
      {kids.map((k, i) => <View key={i}>{k}{i < kids.length - 1 && <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.sep, marginLeft: inset }} />}</View>)}
    </Glass>
  );
}

export function Row({ logo, title, sub, right, rightSub, rightColor, onPress, chev }: any) {
  const t = useT();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
      {logo}
      <View style={{ flex: 1 }}><Text style={{ color: t.ink, fontSize: 17, fontWeight: '600', letterSpacing: -0.3 }} numberOfLines={1}>{title}</Text>{!!sub && <Text style={{ color: t.mute, fontSize: 14, marginTop: 1 }} numberOfLines={1}>{sub}</Text>}</View>
      <View style={{ alignItems: 'flex-end' }}><Text style={{ color: t.ink, fontSize: 17, fontWeight: '600', letterSpacing: -0.3 }}>{right}</Text>{!!rightSub && <Text style={{ color: rightColor || t.mute, fontSize: 14, marginTop: 1, fontWeight: rightColor ? '600' : '400' }}>{rightSub}</Text>}</View>
      {chev && <Icon name="chev" color={t.mute} size={16} />}
    </Pressable>
  );
}

export function Skel({ rows = 3 }: { rows?: number }) {
  const t = useT(), v = useRef(new Animated.Value(0.4)).current;
  useEffect(() => { Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 700, useNativeDriver: true }), Animated.timing(v, { toValue: 0.4, duration: 700, useNativeDriver: true })])).start(); }, []);
  return (
    <Group>{Array.from({ length: rows }).map((_, i) => (
      <Animated.View key={i} style={{ opacity: v, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.chip }} /><View style={{ flex: 1, gap: 7 }}><View style={{ height: 12, width: '45%', borderRadius: 6, backgroundColor: t.chip }} /><View style={{ height: 10, width: '25%', borderRadius: 5, backgroundColor: t.chip }} /></View>
      </Animated.View>))}</Group>
  );
}

export function Btn({ label, icon, onPress, kind = 'primary', disabled, full }: any) {
  const t = useT(), sc = useRef(new Animated.Value(1)).current;
  const glass = kind === 'glass', amber = kind === 'amber', fg = glass ? t.ink : amber ? '#0B2D1B' : '#FFFFFF';
  return (
    <Pressable disabled={disabled} onPress={onPress} onPressIn={() => Animated.spring(sc, { toValue: 0.96, useNativeDriver: true }).start()} onPressOut={() => Animated.spring(sc, { toValue: 1, useNativeDriver: true }).start()} style={full ? { alignSelf: 'stretch' } : undefined}>
      <Animated.View style={[{ transform: [{ scale: sc }], opacity: disabled ? 0.4 : 1, height: full ? 56 : 46, borderRadius: 30, borderCurve: 'continuous', paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: glass ? t.glass : amber ? t.amber : t.primary } as any, glass && { borderWidth: 1, borderColor: t.gborder }]}>
        {!!icon && <Icon name={icon} color={fg} size={18} />}<Text style={{ color: fg, fontWeight: '700', fontSize: full ? 17 : 15, letterSpacing: -0.2 }}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function Money({ v, size = 48 }: { v: number | null | undefined; size?: number }) {
  const t = useT(), [i, d] = (v ?? 0).toFixed(2).split('.');
  return <Text style={{ fontSize: size, fontWeight: '800', color: t.ink, letterSpacing: -2 }}>${Number(i).toLocaleString('en')}<Text style={{ color: t.mute, opacity: 0.55 }}>.{d}</Text></Text>;
}

export function StatCard({ icon, color, label, value }: any) {
  const t = useT();
  return (
    <Glass style={{ flex: 1, height: 118, marginBottom: 0, justifyContent: 'space-between' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}><Icon name={icon} color={color} size={16} /><Text style={{ color: t.mute, fontSize: 14, fontWeight: '500' }}>{label}</Text></View>
      <Text style={{ color: t.ink, fontSize: 28, fontWeight: '700', letterSpacing: -1 }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </Glass>
  );
}

// Floating glass tab bar with labels.
export function TabBar({ items, active, onPress }: any) {
  const t = useT();
  return (
    <View style={{ position: 'absolute', bottom: 22, left: 16, right: 16, flexDirection: 'row', backgroundColor: t.nav, borderRadius: 34, borderCurve: 'continuous', borderWidth: 1, borderColor: t.gborder, padding: 6 } as any}>
      {items.map((it: any) => { const on = active === it.k; return (
        <Pressable key={it.k} onPress={() => onPress(it.k)} style={{ flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 26, backgroundColor: on ? t.chip : 'transparent' }}>
          <Icon name={it.icon} color={on ? t.primary === '#0B2D1B' ? '#0B2D1B' : '#6FD39A' : t.mute} size={22} />
          <Text style={{ fontSize: 11, marginTop: 3, fontWeight: on ? '700' : '500', color: on ? t.ink : t.mute }}>{it.label}</Text>
        </Pressable>); })}
    </View>
  );
}

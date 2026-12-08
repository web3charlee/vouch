import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export const C = { deep: '#0B2D1B', moss: '#4E7A4A', amber: '#D9A652', cream: '#EEF1D6', brick: '#B5452E', card: '#F8F9EC', mute: '#5E7561' };
export const VC: any = { CLEAR: C.moss, HOLD: C.amber, STOP: C.brick };

// Fade + rise on mount. Give each screen a key so every screen change animates.
export function Enter({ children, delay = 0, style }: any) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.timing(v, { toValue: 1, duration: 450, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, []);
  return <Animated.View style={[{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }, style]}>{children}</Animated.View>;
}

// Three slanted bars: the Solana motif.
export const Bars = ({ w = 34 }: { w?: number }) => (
  <View style={{ transform: [{ skewX: '-20deg' }], gap: 3 }}>
    {[C.amber, C.cream, C.moss].map((c, i) => <View key={i} style={{ width: w, height: 5, borderRadius: 2, backgroundColor: c, marginLeft: i === 1 ? 6 : 0 }} />)}
  </View>
);

// Forest Glow hero: deep green, moss mid, amber glow from the top right.
export function Hero({ children, tall = 0.44 }: any) {
  const { height } = useWindowDimensions();
  return (
    <View style={{ height: height * tall, overflow: 'hidden' }}>
      <LinearGradient colors={[C.deep, '#173F26', C.moss]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient colors={['#D9A652E6', '#D9A65200']} start={{ x: 1, y: 0 }} end={{ x: 0.3, y: 0.7 }} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}

// Vee, the mascot. Eyes wander and blink; the face reacts to the verdict.
export function Vee({ mood }: { mood: 'idle' | 'happy' | 'worried' | 'alarm' }) {
  const look = useRef(new Animated.ValueXY()).current, blink = useRef(new Animated.Value(1)).current, pup = useRef(new Animated.Value(1)).current, bob = useRef(new Animated.Value(0)).current, shake = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([Animated.timing(bob, { toValue: -8, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), Animated.timing(bob, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true })])).start();
    const t = setInterval(() => Animated.sequence([Animated.timing(blink, { toValue: 0.08, duration: 90, useNativeDriver: true }), Animated.timing(blink, { toValue: 1, duration: 120, useNativeDriver: true })]).start(), 3200);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const to = mood === 'happy' ? { x: 0, y: -9 } : mood === 'worried' ? { x: 12, y: 7 } : mood === 'alarm' ? { x: 0, y: 0 } : { x: 0, y: 0 };
    Animated.spring(look, { toValue: to, useNativeDriver: true }).start();
    Animated.spring(pup, { toValue: mood === 'alarm' ? 0.55 : mood === 'happy' ? 1.15 : 1, useNativeDriver: true }).start();
    if (mood === 'alarm') Animated.sequence([6, -6, 5, -5, 0].map((x) => Animated.timing(shake, { toValue: x, duration: 60, useNativeDriver: true }))).start();
    let id: any;
    if (mood === 'idle') { const w = () => { Animated.timing(look, { toValue: { x: (Math.random() - 0.5) * 18, y: (Math.random() - 0.5) * 10 }, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start(); id = setTimeout(w, 1500); }; id = setTimeout(w, 800); }
    return () => clearTimeout(id);
  }, [mood]);
  const eye = (
    <Animated.View style={[s.eye, { transform: [{ scaleY: blink }] }]}>
      <Animated.View style={[s.pupil, { transform: [{ translateX: look.x }, { translateY: look.y }, { scale: pup }] }]}><View style={s.glint} /></Animated.View>
    </Animated.View>
  );
  return (
    <Animated.View style={{ alignItems: 'center', transform: [{ translateY: bob }, { translateX: shake }] }}>
      <View style={s.body}><View style={{ flexDirection: 'row', gap: 14, marginTop: 26 }}>{eye}{eye}</View>
        <View style={[s.mouth, mood === 'happy' && { height: 22, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 }, mood === 'alarm' && { width: 14, height: 14, borderRadius: 7 }]} />
      </View>
    </Animated.View>
  );
}

export function Pill({ label, onPress, disabled, tone = 'deep' }: any) {
  const sc = useRef(new Animated.Value(1)).current, dark = tone === 'deep';
  return (
    <Pressable disabled={disabled} onPress={onPress} onPressIn={() => Animated.spring(sc, { toValue: 0.96, useNativeDriver: true }).start()} onPressOut={() => Animated.spring(sc, { toValue: 1, useNativeDriver: true }).start()}>
      <Animated.View style={[s.pill, { backgroundColor: dark ? C.deep : C.amber, opacity: disabled ? 0.4 : 1, transform: [{ scale: sc }] }]}>
        <Text style={[s.pillT, { color: dark ? C.cream : C.deep }]}>{label}</Text>
        <View style={[s.arrow, { backgroundColor: dark ? C.amber : C.deep }]}><Text style={{ color: dark ? C.deep : C.cream, fontWeight: '900' }}>→</Text></View>
      </Animated.View>
    </Pressable>
  );
}

// Verdict seal that thuds onto the screen.
export function Seal({ verdict }: { verdict: 'CLEAR' | 'HOLD' | 'STOP' }) {
  const v = useRef(new Animated.Value(0)).current, col = VC[verdict], word = { CLEAR: 'Cleared', HOLD: 'Hold up', STOP: 'Denied' }[verdict];
  useEffect(() => { Animated.spring(v, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }).start(); }, []);
  return (
    <Animated.View style={[s.seal, { borderColor: col, opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) }, { rotate: '-10deg' }] }]}>
      <View style={[s.sealIn, { borderColor: col }]}><Text style={[s.sealS, { color: col }]}>VOUCH</Text><Text style={[s.sealW, { color: col }]}>{word}</Text></View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  body: { width: 200, height: 150, borderRadius: 100, backgroundColor: C.moss, alignItems: 'center', borderWidth: 3, borderColor: '#6E9A66' },
  eye: { width: 70, height: 70, borderRadius: 35, backgroundColor: C.cream, alignItems: 'center', justifyContent: 'center' },
  pupil: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.deep },
  glint: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.cream, marginLeft: 6, marginTop: 5 },
  mouth: { marginTop: 14, width: 30, height: 10, borderBottomLeftRadius: 14, borderBottomRightRadius: 14, backgroundColor: C.deep },
  pill: { height: 62, borderRadius: 31, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 26, paddingRight: 8 },
  pillT: { fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  arrow: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  seal: { width: 132, height: 132, borderRadius: 66, borderWidth: 3, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEF1D6EE' },
  sealIn: { width: 116, height: 116, borderRadius: 58, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sealS: { fontSize: 10, fontWeight: '800', letterSpacing: 3 },
  sealW: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
});

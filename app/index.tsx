import { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Image, Pressable, Linking } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../src/store/authStore';
import { Product } from '../src/constants/colors';
import { BrandLogo } from '../src/components/brand/BrandLogo';
import { NxraFooter } from '../src/components/brand/NxraFooter';
import { PressScale, homeForRole } from '../src/components/common';
import { SUPPORT_URL } from '../src/services/support.service';

const library = require('../assets/brand/splash-library.png');

export default function SplashScreen() {
  const { session, profile, isInitialized } = useAuthStore();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const fade = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(18)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start();
  }, []);

  if (isInitialized && session) return <Redirect href={homeForRole(profile?.role ?? (session.user as any)?.role) as any} />;

  return (
    <LinearGradient colors={['#EAF1FF', '#F7FAFF', '#FFFFFF']} style={styles.flex}>
      <Animated.View style={[styles.top, { paddingTop: insets.top + 44, opacity: fade, transform: [{ translateY: rise }] }]}>
        <BrandLogo size="lg" />
      </Animated.View>

      <View style={styles.photoWrap}>
        <Image source={library} style={styles.photo} resizeMode="cover" />
        <LinearGradient colors={['transparent', Product.headerFrom]} style={styles.photoFade} />
      </View>

      <LinearGradient colors={[Product.headerFrom, '#1E40AF']} style={[styles.bottom, { paddingBottom: insets.bottom + 8 }]}>
        <Text style={styles.headline}>Reading centres, simply managed</Text>

        <PressScale style={styles.cta} disabled={!isInitialized} onPress={() => router.push('/(auth)/login')} accessibilityLabel="Log in">
          <Ionicons name="log-in-outline" size={20} color={Product.blue} />
          <Text style={styles.ctaText}>Log in</Text>
        </PressScale>

        <Text style={styles.newHere}>New to LivConnect? Create an account</Text>
        <View style={styles.pair}>
          <PressScale style={styles.secondary} disabled={!isInitialized} onPress={() => router.push('/(auth)/register-student' as any)}>
            <Ionicons name="school-outline" size={18} color="#fff" />
            <Text style={styles.secondaryText}>Student</Text>
          </PressScale>
          <PressScale style={styles.secondary} disabled={!isInitialized} onPress={() => router.push('/(auth)/register-owner' as any)}>
            <Ionicons name="business-outline" size={18} color="#fff" />
            <Text style={styles.secondaryText}>Library owner</Text>
          </PressScale>
        </View>

        <Pressable onPress={() => Linking.openURL(SUPPORT_URL)} hitSlop={8} style={styles.support}>
          <Ionicons name="headset-outline" size={14} color="rgba(255,255,255,0.8)" />
          <Text style={styles.supportText}>Need help? <Text style={styles.supportStrong}>Contact support</Text></Text>
        </Pressable>

        <NxraFooter variant="dark" style={{ marginTop: 6 }} />
      </LinearGradient>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { alignItems: 'center' },
  photoWrap: { flex: 1, marginTop: 22, minHeight: 120 },
  photo: { width: '100%', height: '100%' },
  photoFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  bottom: { alignItems: 'center', paddingHorizontal: 22, paddingTop: 2 },
  headline: { color: '#fff', fontSize: 20, fontWeight: '800', textAlign: 'center', marginBottom: 18 },
  cta: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: '#fff', borderRadius: 16, height: 54, alignSelf: 'stretch',
  },
  ctaText: { color: Product.blue, fontSize: 16, fontWeight: '800' },
  newHere: { color: 'rgba(255,255,255,0.78)', fontSize: 13, marginTop: 18, marginBottom: 10, fontWeight: '600' },
  pair: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  secondary: {
    flex: 1, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 16, height: 50,
    borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.55)', backgroundColor: 'rgba(255,255,255,0.08)',
  },
  secondaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  support: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16 },
  supportText: { color: 'rgba(255,255,255,0.75)', fontSize: 13 },
  supportStrong: { color: '#fff', fontWeight: '700', textDecorationLine: 'underline' },
});

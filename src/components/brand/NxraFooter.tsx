import React from 'react';
import { View, Text, Image, StyleSheet, ViewStyle } from 'react-native';
import { Brand } from '../../constants/colors';

const nxra = require('../../../assets/brand/nxra-logo.png');

export function NxraFooter({ variant = 'light', style }: { variant?: 'light' | 'dark'; style?: ViewStyle }) {
  const dark = variant === 'dark';
  return (
    <View style={[styles.wrap, style]}>
      <Text style={[styles.by, { color: dark ? 'rgba(255,255,255,0.6)' : '#94A3B8' }]}>Powered by</Text>
      <View style={styles.badge}>
        <Image source={nxra} style={styles.logo} resizeMode="cover" />
        <Text style={styles.name}>NXRA</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10 },
  by: { fontSize: 11, marginRight: 6, fontWeight: '500' },
  badge: { flexDirection: 'row', alignItems: 'center', backgroundColor: Brand.dark, borderRadius: 20, paddingLeft: 3, paddingRight: 10, paddingVertical: 3 },
  logo: { width: 22, height: 22, borderRadius: 11 },
  name: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', letterSpacing: 2, marginLeft: 5 },
});

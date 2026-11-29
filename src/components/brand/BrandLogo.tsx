import React from 'react';
import { View, Text, Image, StyleSheet, ViewStyle } from 'react-native';
import { Product } from '../../constants/colors';

const mark = require('../../../assets/brand/libconnect-mark.png');

type Props = {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'dark' | 'light';
  showTagline?: boolean;
  horizontal?: boolean;
  style?: ViewStyle;
};

const SIZES = {
  sm: { mark: 34, name: 18, tag: 9 },
  md: { mark: 64, name: 28, tag: 12 },
  lg: { mark: 110, name: 40, tag: 15 },
};

export function BrandLogo({ size = 'md', variant = 'dark', showTagline = true, horizontal = false, style }: Props) {
  const s = SIZES[size];
  const nameColor = variant === 'dark' ? Product.navy : '#FFFFFF';
  const tagColor = variant === 'dark' ? Product.textMuted : 'rgba(255,255,255,0.8)';
  const markEl = (
    <View style={variant === 'light' ? [styles.markBubble, { width: s.mark + 12, height: s.mark + 12, borderRadius: (s.mark + 12) / 2 }] : null}>
      <Image source={mark} style={{ width: s.mark, height: s.mark * 0.79 }} resizeMode="contain" />
    </View>
  );

  return (
    <View style={[horizontal ? styles.row : styles.col, style]}>
      {markEl}
      <View style={horizontal ? { marginLeft: 8 } : { alignItems: 'center', marginTop: 6 }}>
        <Text style={[styles.name, { fontSize: s.name, color: nameColor }]}>
          Liv<Text style={{ color: variant === 'dark' ? Product.blue : '#BFDBFE' }}>Connect</Text>
        </Text>
        {showTagline && <Text style={[styles.tag, { fontSize: s.tag, color: tagColor }]}>Smart Library. Smart You.</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  col: { alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  markBubble: { backgroundColor: '#FFFFFF', justifyContent: 'center', alignItems: 'center' },
  name: { fontWeight: '800', letterSpacing: -0.5 },
  tag: { fontWeight: '500', marginTop: 1 },
});

import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { Product, UI } from '../../constants/colors';
import { getInitials } from '../../utils/formatters';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface AvatarProps {
  name?: string;
  uri?: string | null;
  size?: AvatarSize;
  color?: string;
  ring?: boolean;
}

const SIZE_MAP: Record<AvatarSize, { box: number; font: number }> = {
  xs: { box: 24, font: 10 },
  sm: { box: 34, font: 13 },
  md: { box: 46, font: 16 },
  lg: { box: 64, font: 22 },
  xl: { box: 88, font: 30 },
};

export function Avatar({ name = '', uri, size = 'md', color, ring = false }: AvatarProps) {
  const { box, font } = SIZE_MAP[size];
  const shape = { width: box, height: box, borderRadius: box / 2 };
  const ringStyle = ring ? { borderWidth: 3, borderColor: '#FFFFFF' } : null;

  if (uri) return <Image source={{ uri }} style={[styles.image, shape, ringStyle]} />;

  return (
    <View style={[styles.placeholder, shape, { backgroundColor: color ? color + '22' : UI.tint }, ringStyle]}>
      <Text style={[styles.initials, { fontSize: font, color: color ?? Product.blue }]}>{getInitials(name)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  image: { backgroundColor: UI.skeleton },
  placeholder: { justifyContent: 'center', alignItems: 'center' },
  initials: { fontWeight: '800' },
});

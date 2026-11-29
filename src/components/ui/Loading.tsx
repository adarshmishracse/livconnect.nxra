import React from 'react';
import { View, ActivityIndicator, Text, StyleSheet } from 'react-native';
import { CardShadow, Product, UI } from '../../constants/colors';

interface SpinnerProps {
  size?: 'small' | 'large';
  color?: string;
  fullScreen?: boolean;
  message?: string;
}

export function Spinner({ size = 'large', color = Product.blueBright, fullScreen = false, message }: SpinnerProps) {
  return (
    <View style={fullScreen ? styles.fullScreen : styles.center}>
      <ActivityIndicator size={size} color={color} />
      {!!message && <Text style={styles.message}>{message}</Text>}
    </View>
  );
}

export function LoadingOverlay({ message }: { message?: string }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.overlayBox}>
        <ActivityIndicator size="large" color={Product.blueBright} />
        <Text style={styles.overlayMessage}>{message ?? 'Loading...'}</Text>
      </View>
    </View>
  );
}

export function SkeletonBox({ width, height, borderRadius = 8, style }: {
  width: number | string;
  height: number;
  borderRadius?: number;
  style?: object;
}) {
  return <View style={[styles.skeleton, { width: width as number, height, borderRadius }, style]} />;
}

export function ListSkeleton({ count = 5, style }: { count?: number; style?: object }) {
  return (
    <View style={[styles.listSkeleton, style]}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.skeletonRow}>
          <SkeletonBox width={46} height={46} borderRadius={23} />
          <View style={styles.skeletonContent}>
            <SkeletonBox width="70%" height={14} />
            <SkeletonBox width="45%" height={12} style={{ marginTop: 8 }} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreen: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Product.bg },
  center: { padding: 32, justifyContent: 'center', alignItems: 'center' },
  message: { marginTop: 10, fontSize: 13, color: UI.textMuted },
  overlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: Product.bg, justifyContent: 'center', alignItems: 'center', zIndex: 999,
  },
  overlayBox: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 24, alignItems: 'center', minWidth: 140, ...CardShadow },
  overlayMessage: { marginTop: 12, fontSize: 13, color: UI.textBody, fontWeight: '600' },
  skeleton: { backgroundColor: UI.skeleton },
  listSkeleton: { padding: 16 },
  skeletonRow: {
    flexDirection: 'row', alignItems: 'center', marginBottom: 12,
    backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14,
  },
  skeletonContent: { flex: 1, marginLeft: 12 },
});

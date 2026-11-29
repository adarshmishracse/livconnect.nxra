import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { Colors } from '../../constants/colors';
import { FontSize } from '../../constants/typography';
import { Spacing } from '../../constants/spacing';

interface DividerProps {
  label?: string;
  style?: ViewStyle;
  color?: string;
  thickness?: number;
}

export function Divider({ label, style, color = Colors.gray[200], thickness = 1 }: DividerProps) {
  if (label) {
    return (
      <View style={[styles.labelRow, style]}>
        <View style={[styles.line, { backgroundColor: color, height: thickness }]} />
        <Text style={styles.label}>{label}</Text>
        <View style={[styles.line, { backgroundColor: color, height: thickness }]} />
      </View>
    );
  }

  return <View style={[styles.divider, { backgroundColor: color, height: thickness }, style]} />;
}

const styles = StyleSheet.create({
  divider: { width: '100%', marginVertical: Spacing[2] },
  labelRow: { flexDirection: 'row', alignItems: 'center', marginVertical: Spacing[3] },
  line: { flex: 1 },
  label: { fontSize: FontSize.xs, color: Colors.gray[400], marginHorizontal: Spacing[2] },
});

import React, { useCallback } from 'react';
import { View, Text, TouchableOpacity, Animated, StyleSheet } from 'react-native';
import { Colors } from '../../constants/colors';
import { FontSize } from '../../constants/typography';
import { Spacing } from '../../constants/spacing';

interface ToggleProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label?: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
  style?: object;
}

export function Toggle({ value, onValueChange, label, disabled = false, size = 'md', style }: ToggleProps) {
  const isSmall = size === 'sm';
  const trackW = isSmall ? 36 : 48;
  const trackH = isSmall ? 20 : 26;
  const thumbSize = isSmall ? 16 : 22;
  const thumbOffset = isSmall ? 2 : 2;
  const thumbTravel = trackW - thumbSize - thumbOffset * 2;

  const translateX = React.useRef(new Animated.Value(value ? thumbTravel : 0)).current;

  React.useEffect(() => {
    Animated.spring(translateX, {
      toValue: value ? thumbTravel : 0,
      useNativeDriver: true,
      bounciness: 4,
    }).start();
  }, [value, thumbTravel, translateX]);

  const handlePress = useCallback(() => {
    if (!disabled) onValueChange(!value);
  }, [disabled, onValueChange, value]);

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={disabled}
      activeOpacity={0.8}
      style={[styles.container, style as any]}
    >
      <Animated.View
        style={[
          styles.track,
          {
            width: trackW,
            height: trackH,
            borderRadius: trackH / 2,
            backgroundColor: value ? Colors.primary[500] : Colors.gray[300],
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.thumb,
            {
              width: thumbSize,
              height: thumbSize,
              borderRadius: thumbSize / 2,
              top: thumbOffset,
              left: thumbOffset,
              transform: [{ translateX }],
            },
          ]}
        />
      </Animated.View>
      {label && <Text style={[styles.label, disabled && styles.labelDisabled]}>{label}</Text>}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', gap: Spacing[2] },
  track: { position: 'relative' },
  thumb: { position: 'absolute', backgroundColor: Colors.white, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  label: { fontSize: FontSize.base, color: Colors.gray[800] },
  labelDisabled: { color: Colors.gray[400] },
});

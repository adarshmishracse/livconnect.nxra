import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, TextInputProps, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../constants/colors';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  icon?: IconName;
  isPassword?: boolean;
  required?: boolean;
  containerStyle?: ViewStyle | object;
}

export function Input({
  label,
  error,
  helperText,
  leftIcon,
  rightIcon,
  icon,
  isPassword = false,
  required = false,
  containerStyle,
  style,
  multiline,
  onFocus,
  onBlur,
  ...props
}: InputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const borderColor = error ? '#EF4444' : isFocused ? Product.blue : UI.border;

  return (
    <View style={[styles.container, containerStyle]}>
      {!!label && (
        <Text style={styles.label}>
          {label}
          {required && <Text style={styles.required}> *</Text>}
        </Text>
      )}
      <View style={[styles.wrapper, multiline && styles.wrapperMulti, { borderColor, backgroundColor: isFocused ? '#FFFFFF' : UI.inputBg }]}>
        {icon && <Ionicons name={icon} size={18} color={isFocused ? Product.blue : UI.textMuted} style={styles.leftIcon} />}
        {leftIcon && <View style={styles.leftIcon}>{leftIcon}</View>}
        <TextInput
          style={[styles.input, multiline && styles.inputMulti, style]}
          placeholderTextColor={UI.textFaint}
          secureTextEntry={isPassword && !showPassword}
          multiline={multiline}
          onFocus={(e) => { setIsFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setIsFocused(false); onBlur?.(e); }}
          {...props}
        />
        {isPassword ? (
          <TouchableOpacity style={styles.rightIcon} onPress={() => setShowPassword(!showPassword)} hitSlop={8}>
            <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={UI.textMuted} />
          </TouchableOpacity>
        ) : rightIcon ? (
          <View style={styles.rightIcon}>{rightIcon}</View>
        ) : null}
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
      {!error && !!helperText && <Text style={styles.helper}>{helperText}</Text>}
    </View>
  );
}

export const inputStyles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', color: UI.textBody, marginBottom: 6 },
  field: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    height: 50, borderWidth: 1, borderColor: UI.border, borderRadius: 12,
    paddingHorizontal: 14, backgroundColor: UI.inputBg,
  },
  fieldError: { borderColor: '#EF4444' },
  value: { flex: 1, fontSize: 14, color: UI.text },
  placeholder: { color: UI.textFaint },
  error: { fontSize: 11, color: UI.danger, marginTop: 4, marginLeft: 2 },
});

const styles = StyleSheet.create({
  container: { marginBottom: 14 },
  label: inputStyles.label,
  required: { color: '#EF4444' },
  wrapper: { flexDirection: 'row', alignItems: 'center', height: 50, borderWidth: 1, borderRadius: 12 },
  wrapperMulti: { height: undefined, minHeight: 96, alignItems: 'flex-start', paddingVertical: 10 },
  input: { flex: 1, height: '100%', paddingHorizontal: 14, fontSize: 14, color: UI.text, outlineStyle: 'none' } as any,
  inputMulti: { textAlignVertical: 'top', minHeight: 76 },
  leftIcon: { marginLeft: 14, marginRight: -4 },
  rightIcon: { paddingRight: 14, paddingLeft: 4, justifyContent: 'center', alignItems: 'center' },
  error: inputStyles.error,
  helper: { fontSize: 11, color: UI.textMuted, marginTop: 4, marginLeft: 2 },
});

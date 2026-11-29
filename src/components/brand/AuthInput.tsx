import React, { useState } from 'react';
import { View, TextInput, Text, TouchableOpacity, StyleSheet, TextInputProps } from 'react-native';
import { Controller } from 'react-hook-form';
import { Ionicons } from '@expo/vector-icons';
import { Product } from '../../constants/colors';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

type Props = TextInputProps & {
  name: string;
  control: any;
  icon: IconName;
  password?: boolean;
};

export function AuthInput({ name, control, icon, password, ...rest }: Props) {
  const [hidden, setHidden] = useState(true);
  const [focused, setFocused] = useState(false);
  return (
    <Controller
      name={name}
      control={control}
      render={({ field: { value, onChange, onBlur }, fieldState: { error } }) => (
        <View style={styles.wrap}>
          <View style={[styles.box, focused && styles.focused, !!error && styles.errorBox]}>
            <Ionicons name={icon} size={18} color={focused ? Product.blue : '#64748B'} />
            <TextInput
              {...rest}
              value={value}
              onChangeText={onChange}
              onFocus={() => setFocused(true)}
              onBlur={() => { setFocused(false); onBlur(); }}
              secureTextEntry={password ? hidden : false}
              placeholderTextColor="#94A3B8"
              style={styles.input}
            />
            {password && (
              <TouchableOpacity onPress={() => setHidden(h => !h)} hitSlop={10}>
                <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={19} color="#64748B" />
              </TouchableOpacity>
            )}
          </View>
          {!!error && <Text style={styles.error}>{error.message}</Text>}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  box: {
    flexDirection: 'row', alignItems: 'center', height: 50, borderRadius: 12,
    borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F8FAFF', paddingHorizontal: 14,
  },
  focused: { borderColor: Product.blue, backgroundColor: '#FFFFFF' },
  errorBox: { borderColor: '#EF4444' },
  input: { flex: 1, marginLeft: 10, fontSize: 14, color: '#0F172A', height: '100%', outlineStyle: 'none' } as any,
  error: { color: '#DC2626', fontSize: 11, marginTop: 4, marginLeft: 4 },
});

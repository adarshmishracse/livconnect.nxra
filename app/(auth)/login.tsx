import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Product, UI } from '../../src/constants/colors';
import { AuthScaffold } from '../../src/components/brand/AuthScaffold';
import { Field, ActionButton, errorMessage } from '../../src/components/common';
import { useLogin } from '../../src/hooks/useAuth';
import { useUIStore } from '../../src/store/uiStore';

const illustration = require('../../assets/brand/login-illustration.png');

export default function LoginScreen() {
  const router = useRouter();
  const login = useLogin();
  const addToast = useUIStore((s) => s.addToast);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});

  const submit = () => {
    const e: typeof errors = {};
    if (!identifier.trim()) e.identifier = 'Enter your mobile number or email';
    if (!password) e.password = 'Enter your password';
    setErrors(e);
    if (Object.keys(e).length) return;
    login.mutate({ identifier: identifier.trim(), password }, {
      onError: (err) => addToast({ type: 'error', message: errorMessage(err) }),
    });
  };

  return (
    <AuthScaffold
      title="Welcome back" subtitle="Log in to continue"
      hero={<Image source={illustration} style={styles.illustration} resizeMode="contain" />}
    >
      <Field
        icon="call-outline" placeholder="Mobile number or email" value={identifier} onChangeText={setIdentifier}
        autoCapitalize="none" autoComplete="username" error={errors.identifier} returnKeyType="next"
      />
      <Field
        icon="lock-closed-outline" placeholder="Password" value={password} onChangeText={setPassword} secure
        autoComplete="current-password" error={errors.password} onSubmitEditing={submit} returnKeyType="go"
      />
      <Pressable onPress={() => router.push('/(auth)/forgot-password')} style={styles.forgot} hitSlop={8}>
        <Text style={styles.forgotText}>Forgot password?</Text>
      </Pressable>

      <ActionButton label="Log in" onPress={submit} loading={login.isPending} />

      <View style={styles.divider}>
        <View style={styles.line} /><Text style={styles.or}>New here?</Text><View style={styles.line} />
      </View>
      <View style={styles.pair}>
        <ActionButton label="Student" icon="school-outline" variant="secondary" style={{ flex: 1 }}
          onPress={() => router.push('/(auth)/register-student' as any)} />
        <ActionButton label="Library owner" icon="business-outline" variant="secondary" style={{ flex: 1 }}
          onPress={() => router.push('/(auth)/register-owner' as any)} />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  illustration: { width: '100%', height: 130, marginTop: 16 },
  forgot: { alignSelf: 'flex-end', marginBottom: 18, marginTop: -4 },
  forgotText: { fontSize: 13.5, color: Product.blue, fontWeight: '700' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 20 },
  line: { flex: 1, height: 1, backgroundColor: UI.border },
  or: { fontSize: 12.5, color: UI.textFaint, fontWeight: '600' },
  pair: { flexDirection: 'row', gap: 10 },
});

import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../src/constants/colors';
import { AuthScaffold } from '../../src/components/brand/AuthScaffold';
import { Field, ActionButton, Note, errorMessage } from '../../src/components/common';
import { useRegister } from '../../src/hooks/useAuth';
import { useUIStore } from '../../src/store/uiStore';

const MOBILE = /^(\+?91)?[6-9]\d{9}$/;

export default function RegisterOwnerScreen() {
  const router = useRouter();
  const register = useRegister();
  const addToast = useUIStore((s) => s.addToast);
  const [f, setF] = useState({ full_name: '', phone: '', email: '', password: '', business_name: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const submit = () => {
    const e: Record<string, string> = {};
    if (f.full_name.trim().length < 2) e.full_name = 'Enter your full name';
    if (!MOBILE.test(f.phone.replace(/[\s-]/g, ''))) e.phone = 'Enter a valid 10-digit mobile number';
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Enter a valid email';
    if (f.password.length < 8) e.password = 'At least 8 characters';
    if (f.business_name.trim().length < 2) e.business_name = 'Enter your business name';
    setErrors(e);
    if (Object.keys(e).length) return;
    register.mutate({
      account_type: 'owner', full_name: f.full_name.trim(), phone: f.phone.replace(/[\s-]/g, ''),
      email: f.email.trim() || undefined, password: f.password, business_name: f.business_name.trim(),
    }, { onError: (err) => addToast({ type: 'error', message: errorMessage(err) }) });
  };

  return (
    <AuthScaffold title="Register your business" subtitle="Manage all your reading centres from one owner account">
      <View style={styles.badge}>
        <Ionicons name="business" size={26} color={Product.blue} />
      </View>
      <Field label="Full name" icon="person-outline" value={f.full_name} onChangeText={set('full_name')} error={errors.full_name} required autoCapitalize="words" />
      <Field label="Mobile number" icon="call-outline" value={f.phone} onChangeText={set('phone')} error={errors.phone} required keyboardType="phone-pad" maxLength={14} hint="This is your login ID" />
      <Field label="Email" icon="mail-outline" value={f.email} onChangeText={set('email')} error={errors.email} keyboardType="email-address" autoCapitalize="none" placeholder="Optional" />
      <Field label="Password" icon="lock-closed-outline" value={f.password} onChangeText={set('password')} error={errors.password} required secure placeholder="At least 8 characters" />
      <Field label="Business name" icon="storefront-outline" value={f.business_name} onChangeText={set('business_name')} error={errors.business_name} required autoCapitalize="words" placeholder="e.g. Sharma Reading Centres" />
      <Note text="After signing up you can add your libraries, floors, seats, shifts, prices and librarians." />
      <ActionButton label="Create owner account" onPress={submit} loading={register.isPending} style={{ marginTop: 16 }} />
      <Pressable onPress={() => router.replace('/(auth)/login')} style={styles.footer} hitSlop={8}>
        <Text style={styles.footerText}>Already have an account? <Text style={styles.link}>Log in</Text></Text>
      </Pressable>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  badge: { width: 64, height: 64, borderRadius: 32, backgroundColor: UI.tint, alignSelf: 'center', justifyContent: 'center', alignItems: 'center', marginBottom: 18 },
  footer: { alignSelf: 'center', marginTop: 18 },
  footerText: { fontSize: 14, color: UI.textMuted },
  link: { color: Product.blue, fontWeight: '800' },
});

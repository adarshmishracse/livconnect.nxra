import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../src/constants/colors';
import { AuthScaffold } from '../../src/components/brand/AuthScaffold';
import { Field, ActionButton, FilterChips, FileUploadButton, Note, errorMessage } from '../../src/components/common';
import { authService } from '../../src/services/auth.service';
import { meService, type MeProfile } from '../../src/services/me.service';
import { useAuthStore } from '../../src/store/authStore';
import { useUIStore } from '../../src/store/uiStore';

const MOBILE = /^(\+?91)?[6-9]\d{9}$/;
const EDUCATION = ['School', '12th pass', 'Graduate', 'Post graduate', 'Competitive exams', 'Other'] as const;
type Step = 1 | 2 | 3;

/**
 * S1 Student registration in three short steps. The account is created after step 1 (so the photo
 * can be uploaded), but the session is only handed to the app at the end — otherwise the auth layout
 * would redirect to the dashboard mid-flow.
 */
export default function RegisterStudentScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { setSession, setProfile } = useAuthStore();
  const addToast = useUIStore((s) => s.addToast);
  const [step, setStep] = useState<Step>(1);
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<{ token: string; user: MeProfile } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [a, setA] = useState({ full_name: '', phone: '', email: '', password: '' });
  const [b, setB] = useState({
    avatar_url: '', date_of_birth: '', education: '', school_college: '', course: '',
    emergency_contact_name: '', emergency_contact_phone: '',
  });
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | undefined>();
  const [codeSent, setCodeSent] = useState(false);

  const finish = (user?: MeProfile) => {
    if (!account) return;
    qc.clear();
    setSession({ access_token: account.token, user: (user ?? account.user) as any });
    setProfile((user ?? account.user) as any);
    router.replace('/');
  };

  const submitAccount = async () => {
    const e: Record<string, string> = {};
    if (a.full_name.trim().length < 2) e.full_name = 'Enter your full name';
    if (!MOBILE.test(a.phone.replace(/[\s-]/g, ''))) e.phone = 'Enter a valid 10-digit mobile number';
    if (a.email && !/^\S+@\S+\.\S+$/.test(a.email.trim())) e.email = 'Enter a valid email';
    if (a.password.length < 8) e.password = 'At least 8 characters';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const res = await authService.register({
        account_type: 'student', full_name: a.full_name.trim(), phone: a.phone.replace(/[\s-]/g, ''),
        email: a.email.trim() || undefined, password: a.password,
      });
      setAccount({ token: res.session.access_token, user: res.user as MeProfile });
      setStep(2);
    } catch (err) {
      addToast({ type: 'error', message: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const submitAbout = async () => {
    const e: Record<string, string> = {};
    if (b.date_of_birth && !/^\d{4}-\d{2}-\d{2}$/.test(b.date_of_birth)) e.date_of_birth = 'Use YYYY-MM-DD';
    if (b.emergency_contact_phone && !MOBILE.test(b.emergency_contact_phone.replace(/[\s-]/g, ''))) e.emergency_contact_phone = 'Enter a valid mobile number';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const payload = Object.fromEntries(Object.entries(b).filter(([, v]) => v)) as any;
      if (Object.keys(payload).length) await meService.update(payload);
      setStep(3);
    } catch (err) {
      addToast({ type: 'error', message: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async () => {
    setBusy(true);
    try {
      const r = await meService.requestVerification('phone');
      setDevCode(r?.dev_code);
      setCodeSent(true);
    } catch (err) {
      addToast({ type: 'error', message: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    try {
      await meService.confirmVerification('phone', code.trim());
      const me = await meService.get().catch(() => undefined);
      addToast({ type: 'success', message: 'Mobile number verified' });
      finish(me);
    } catch (err) {
      addToast({ type: 'error', message: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const titles: Record<Step, [string, string]> = {
    1: ['Create student account', 'One account for every library you join'],
    2: ['About you', 'Helps your library know you — you can edit this later'],
    3: ['Verify your mobile', `We'll confirm ${a.phone || 'your number'} with a one-time code`],
  };

  return (
    <AuthScaffold
      title={titles[step][0]} subtitle={titles[step][1]}
      onBack={step === 1 ? undefined : () => (step === 3 ? setStep(2) : finish())}
      hero={<Steps step={step} />}
    >
      {step === 1 && (
        <>
          <Field label="Full name" icon="person-outline" value={a.full_name} onChangeText={(v) => setA((p) => ({ ...p, full_name: v }))} error={errors.full_name} required autoCapitalize="words" />
          <Field label="Mobile number" icon="call-outline" value={a.phone} onChangeText={(v) => setA((p) => ({ ...p, phone: v }))} error={errors.phone} required keyboardType="phone-pad" maxLength={14} hint="This is your login ID" />
          <Field label="Email" icon="mail-outline" value={a.email} onChangeText={(v) => setA((p) => ({ ...p, email: v }))} error={errors.email} keyboardType="email-address" autoCapitalize="none" placeholder="Optional" />
          <Field label="Password" icon="lock-closed-outline" value={a.password} onChangeText={(v) => setA((p) => ({ ...p, password: v }))} error={errors.password} required secure placeholder="At least 8 characters" />
          <ActionButton label="Continue" onPress={submitAccount} loading={busy} style={{ marginTop: 6 }} />
          <Pressable onPress={() => router.replace('/(auth)/login')} style={styles.footer} hitSlop={8}>
            <Text style={styles.footerText}>Already have an account? <Text style={styles.link}>Log in</Text></Text>
          </Pressable>
        </>
      )}

      {step === 2 && (
        <>
          <View style={{ alignItems: 'center', marginBottom: 18 }}>
            <FileUploadButton variant="avatar" size={92} value={b.avatar_url} label="Add profile photo" onUploaded={(url) => setB((p) => ({ ...p, avatar_url: url }))} />
          </View>
          <Field label="Date of birth" icon="calendar-outline" value={b.date_of_birth} onChangeText={(v) => setB((p) => ({ ...p, date_of_birth: v }))} placeholder="YYYY-MM-DD (optional)" error={errors.date_of_birth} />
          <Text style={styles.label}>Education</Text>
          <FilterChips
            options={EDUCATION.map((e) => ({ label: e, value: e }))} value={b.education as any}
            onChange={(v) => setB((p) => ({ ...p, education: v }))} style={{ marginBottom: 14 }}
          />
          <Field label="School / college" icon="business-outline" value={b.school_college} onChangeText={(v) => setB((p) => ({ ...p, school_college: v }))} />
          <Field label="Course" icon="book-outline" value={b.course} onChangeText={(v) => setB((p) => ({ ...p, course: v }))} placeholder="e.g. B.Com, NEET, UPSC" />
          <Field label="Emergency contact name" icon="people-outline" value={b.emergency_contact_name} onChangeText={(v) => setB((p) => ({ ...p, emergency_contact_name: v }))} />
          <Field label="Emergency contact mobile" icon="call-outline" value={b.emergency_contact_phone} onChangeText={(v) => setB((p) => ({ ...p, emergency_contact_phone: v }))} keyboardType="phone-pad" maxLength={14} error={errors.emergency_contact_phone} />
          <ActionButton label="Continue" onPress={submitAbout} loading={busy} style={{ marginTop: 6 }} />
          <ActionButton label="Skip for now" variant="ghost" onPress={() => setStep(3)} style={{ marginTop: 4 }} />
        </>
      )}

      {step === 3 && (
        <>
          <View style={styles.verifyIcon}><Ionicons name="shield-checkmark" size={30} color={Tone.success.fg} /></View>
          {!codeSent ? (
            <ActionButton label="Send code" icon="chatbox-ellipses-outline" onPress={sendCode} loading={busy} />
          ) : (
            <>
              <Field
                label="Enter the 6-digit code" icon="keypad-outline" value={code} onChangeText={setCode}
                keyboardType="number-pad" maxLength={6} autoFocus
              />
              {!!devCode && <Note icon="code-slash-outline" text={`Dev code: ${devCode} — local development doesn't send real SMS.`} />}
              <ActionButton label="Verify & finish" onPress={verify} loading={busy} disabled={code.trim().length < 4} style={{ marginTop: 14 }} />
              <Pressable onPress={sendCode} style={styles.footer} hitSlop={8}><Text style={styles.link}>Resend code</Text></Pressable>
            </>
          )}
          <ActionButton label="Verify later" variant="ghost" onPress={() => finish()} style={{ marginTop: 4 }} />
        </>
      )}
    </AuthScaffold>
  );
}

function Steps({ step }: { step: Step }) {
  return (
    <View style={styles.steps}>
      {[1, 2, 3].map((n) => (
        <View key={n} style={[styles.stepBar, n <= step && { backgroundColor: Product.blueBright }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  steps: { flexDirection: 'row', gap: 6, marginTop: 16, alignSelf: 'center', width: 160 },
  stepBar: { flex: 1, height: 5, borderRadius: 3, backgroundColor: UI.border },
  label: { fontSize: 13, fontWeight: '600', color: UI.textBody, marginBottom: 8 },
  footer: { alignSelf: 'center', marginTop: 16 },
  footerText: { fontSize: 14, color: UI.textMuted },
  link: { color: Product.blue, fontWeight: '800', fontSize: 14 },
  verifyIcon: { width: 68, height: 68, borderRadius: 34, backgroundColor: Tone.success.bg, alignSelf: 'center', justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
});

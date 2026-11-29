import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Switch } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../constants/colors';
import {
  useMe, useUpdateMe, useChangePassword, useSessions, useRevokeSession, useUpdatePrefs,
  useRequestVerification, useConfirmVerification,
} from '../../hooks/useMe';
import { useLogout } from '../../hooks/useAuth';
import { useUIStore } from '../../store/uiStore';
import {
  Page, SectionCard, ListRow, Field, ActionButton, Segmented, StatusPill, Note, QueryState, Tap, confirmAction,
} from './primitives';
import { FileUploadButton } from './FileUploadButton';
import { ROLE_LABEL } from './routes';
import { errorMessage, fmtDate, relTime } from './format';

type Tab = 'profile' | 'security' | 'preferences';

const PREF_LABELS: Record<string, string> = {
  bookings: 'Booking updates', payments: 'Payments & receipts', memberships: 'Membership reminders',
  announcements: 'Announcements', complaints: 'Complaint updates',
};

/**
 * Profile & settings body shared by every panel: edit profile (photo, education fields for
 * students), change password, active sessions, notification preferences, phone/email verification, logout.
 */
export function ProfileSettings({ showStudentFields }: { showStudentFields?: boolean }) {
  const [tab, setTab] = useState<Tab>('profile');
  const me = useMe();
  const isStudent = showStudentFields ?? me.data?.role === 'member';

  return (
    <Page refreshing={me.isRefetching} onRefresh={() => me.refetch()}>
      <QueryState query={me}>
        {me.data && (
          <View style={styles.hero}>
            <Text style={styles.name}>{me.data.full_name}</Text>
            <Text style={styles.sub}>
              {ROLE_LABEL[me.data.role] ?? me.data.role}{me.data.student_code ? ` · ${me.data.student_code}` : ''}
            </Text>
          </View>
        )}
        <Segmented
          options={[{ label: 'Profile', value: 'profile' }, { label: 'Security', value: 'security' }, { label: 'Preferences', value: 'preferences' }]}
          value={tab} onChange={setTab} style={{ marginTop: 4 }}
        />
        {tab === 'profile' && me.data && <ProfileForm me={me.data} isStudent={isStudent} />}
        {tab === 'security' && <SecurityTab />}
        {tab === 'preferences' && me.data && <PreferencesTab prefs={me.data.notification_prefs ?? {}} />}
        <LogoutRow />
      </QueryState>
    </Page>
  );
}

function ProfileForm({ me, isStudent }: { me: any; isStudent: boolean }) {
  const update = useUpdateMe();
  const addToast = useUIStore((s) => s.addToast);
  const [form, setForm] = useState({
    full_name: me.full_name ?? '', email: me.email ?? '', avatar_url: me.avatar_url ?? '',
    education: me.education ?? '', school_college: me.school_college ?? '', course: me.course ?? '',
    emergency_contact_name: me.emergency_contact_name ?? '', emergency_contact_phone: me.emergency_contact_phone ?? '',
    date_of_birth: me.date_of_birth ?? '',
  });
  useEffect(() => { setForm((f) => ({ ...f, avatar_url: me.avatar_url ?? f.avatar_url })); }, [me.avatar_url]);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const save = (overrides?: Partial<typeof form>) => {
    const data = { ...form, ...overrides };
    if (data.full_name.trim().length < 2) return addToast({ type: 'error', message: 'Please enter your full name.' });
    const payload: Record<string, string | undefined> = {
      full_name: data.full_name.trim(), email: data.email.trim() || undefined, avatar_url: data.avatar_url || undefined,
    };
    if (isStudent) {
      Object.assign(payload, {
        education: data.education || undefined, school_college: data.school_college || undefined, course: data.course || undefined,
        emergency_contact_name: data.emergency_contact_name || undefined, emergency_contact_phone: data.emergency_contact_phone || undefined,
        date_of_birth: data.date_of_birth || undefined,
      });
    }
    update.mutate(payload, {
      onSuccess: () => addToast({ type: 'success', message: 'Profile saved' }),
      onError: (e) => addToast({ type: 'error', message: errorMessage(e) }),
    });
  };

  return (
    <>
      <View style={styles.photo}>
        <FileUploadButton
          variant="avatar" size={96} value={form.avatar_url} label="Profile photo"
          onUploaded={(url) => { setForm((f) => ({ ...f, avatar_url: url })); save({ avatar_url: url }); }}
        />
      </View>
      <SectionCard title="Personal details">
        <Field label="Full name" icon="person-outline" value={form.full_name} onChangeText={set('full_name')} required />
        <Field label="Mobile number" icon="call-outline" value={me.phone ?? ''} editable={false} hint="Your mobile number is your login ID." />
        <Field label="Email" icon="mail-outline" value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
        {isStudent && (
          <Field label="Date of birth" icon="calendar-outline" value={form.date_of_birth} onChangeText={set('date_of_birth')} placeholder="YYYY-MM-DD" />
        )}
      </SectionCard>
      {isStudent && (
        <>
          <SectionCard title="Education">
            <Field label="Education" icon="school-outline" value={form.education} onChangeText={set('education')} placeholder="e.g. Graduate" />
            <Field label="School / college" icon="business-outline" value={form.school_college} onChangeText={set('school_college')} />
            <Field label="Course" icon="book-outline" value={form.course} onChangeText={set('course')} placeholder="e.g. B.Sc, UPSC prep" style={{ marginBottom: 0 }} />
          </SectionCard>
          <SectionCard title="Emergency contact">
            <Field label="Contact name" icon="people-outline" value={form.emergency_contact_name} onChangeText={set('emergency_contact_name')} />
            <Field label="Contact mobile" icon="call-outline" value={form.emergency_contact_phone} onChangeText={set('emergency_contact_phone')} keyboardType="phone-pad" style={{ marginBottom: 0 }} />
          </SectionCard>
        </>
      )}
      <VerificationCard me={me} />
      <ActionButton label="Save changes" onPress={() => save()} loading={update.isPending} style={{ marginTop: 18 }} />
    </>
  );
}

function VerificationCard({ me }: { me: any }) {
  const request = useRequestVerification();
  const confirm = useConfirmVerification();
  const addToast = useUIStore((s) => s.addToast);
  const [pending, setPending] = useState<{ channel: 'phone' | 'email'; dev?: string } | null>(null);
  const [code, setCode] = useState('');

  const start = (channel: 'phone' | 'email') =>
    request.mutate(channel, {
      onSuccess: (r) => { setPending({ channel, dev: r?.dev_code }); setCode(''); },
      onError: (e) => addToast({ type: 'error', message: errorMessage(e) }),
    });
  const submit = () => pending && confirm.mutate({ channel: pending.channel, code: code.trim() }, {
    onSuccess: () => { setPending(null); addToast({ type: 'success', message: 'Verified' }); },
    onError: (e) => addToast({ type: 'error', message: errorMessage(e) }),
  });

  const item = (channel: 'phone' | 'email', label: string, verified?: boolean, available = true) => (
    <ListRow
      icon={channel === 'phone' ? 'phone-portrait-outline' : 'mail-outline'} tone={verified ? 'success' : 'warning'}
      title={label} subtitle={available ? (verified ? 'Verified' : 'Not verified yet') : 'Add an email above first'}
      right={verified ? <StatusPill status="verified" /> : available ? (
        <Pressable onPress={() => start(channel)} hitSlop={8}><Text style={styles.link}>Verify</Text></Pressable>
      ) : undefined}
      last={channel === 'email'}
    />
  );

  return (
    <SectionCard title="Verification" padded={false}>
      {item('phone', 'Mobile number', me.phone_verified)}
      {item('email', 'Email address', me.email_verified, !!me.email)}
      {pending && (
        <View style={{ padding: 16, paddingTop: 4 }}>
          <Field
            label={`Code sent to your ${pending.channel === 'phone' ? 'mobile' : 'email'}`} icon="keypad-outline" value={code}
            onChangeText={setCode} keyboardType="number-pad" maxLength={6}
            hint={pending.dev ? `Dev code: ${pending.dev} (no SMS/email is sent in local development)` : undefined}
          />
          <ActionButton label="Confirm code" onPress={submit} loading={confirm.isPending} disabled={code.trim().length < 4} />
        </View>
      )}
    </SectionCard>
  );
}

function SecurityTab() {
  const change = useChangePassword();
  const sessions = useSessions();
  const revoke = useRevokeSession();
  const addToast = useUIStore((s) => s.addToast);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const err = pw.next && pw.next.length < 8 ? 'At least 8 characters' : pw.confirm && pw.confirm !== pw.next ? 'Passwords do not match' : null;

  const submit = () => {
    if (!pw.current || !pw.next || err) return addToast({ type: 'error', message: err ?? 'Fill in all password fields.' });
    change.mutate({ current: pw.current, next: pw.next }, {
      onSuccess: () => { setPw({ current: '', next: '', confirm: '' }); addToast({ type: 'success', message: 'Password changed' }); },
      onError: (e) => addToast({ type: 'error', message: errorMessage(e) }),
    });
  };

  return (
    <>
      <SectionCard title="Change password">
        <Field label="Current password" icon="lock-closed-outline" secure value={pw.current} onChangeText={(v) => setPw((p) => ({ ...p, current: v }))} />
        <Field label="New password" icon="key-outline" secure value={pw.next} onChangeText={(v) => setPw((p) => ({ ...p, next: v }))} />
        <Field label="Confirm new password" icon="key-outline" secure value={pw.confirm} error={err} onChangeText={(v) => setPw((p) => ({ ...p, confirm: v }))} />
        <ActionButton label="Update password" onPress={submit} loading={change.isPending} />
      </SectionCard>

      <SectionCard title="Login sessions" padded={false}>
        <QueryState query={sessions} skeletonRows={2}>
          {(sessions.data ?? []).length === 0 ? (
            <View style={{ padding: 16 }}><Note text="No other active sessions." /></View>
          ) : (sessions.data ?? []).map((s, i, arr) => (
            <ListRow
              key={s.id} icon={/web/i.test(s.device ?? '') ? 'desktop-outline' : 'phone-portrait-outline'}
              title={s.device || 'Unknown device'} subtitle={`Signed in ${fmtDate(s.created_at, true)} · active ${relTime(s.last_seen_at ?? s.created_at)}`}
              last={i === arr.length - 1}
              right={s.current ? <StatusPill status="active" label="This device" /> : (
                <Pressable
                  hitSlop={8}
                  onPress={() => confirmAction('Sign out this device?', s.device ?? 'This session', 'Sign out', () =>
                    revoke.mutate(s.id, { onError: (e) => addToast({ type: 'error', message: errorMessage(e) }) }), true)}
                >
                  <Text style={[styles.link, { color: Tone.error.fg }]}>Sign out</Text>
                </Pressable>
              )}
            />
          ))}
        </QueryState>
      </SectionCard>
    </>
  );
}

function PreferencesTab({ prefs }: { prefs: Record<string, boolean> }) {
  const update = useUpdatePrefs();
  const [local, setLocal] = useState<Record<string, boolean>>(prefs);
  const toggle = (k: string, v: boolean) => {
    const next = { ...local, [k]: v };
    setLocal(next);
    update.mutate(next);
  };
  return (
    <SectionCard title="Notifications" padded={false}>
      {Object.entries(PREF_LABELS).map(([k, label], i, arr) => (
        <ListRow
          key={k} icon="notifications-outline" title={label} last={i === arr.length - 1}
          right={<Switch value={local[k] !== false} onValueChange={(v) => toggle(k, v)} trackColor={{ true: Product.blueBright, false: UI.border }} thumbColor="#fff" />}
        />
      ))}
    </SectionCard>
  );
}

function LogoutRow() {
  const logout = useLogout();
  const router = useRouter();
  return (
    <Tap
      onPress={() => confirmAction('Log out?', 'You can sign in again any time.', 'Log out', () =>
        logout.mutate(undefined, { onSettled: () => router.replace('/') }), true)}
      style={styles.logout}
    >
      <Ionicons name="log-out-outline" size={20} color={Tone.error.fg} />
      <Text style={styles.logoutText}>Log out</Text>
    </Tap>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', marginBottom: 14 },
  name: { fontSize: 20, fontWeight: '800', color: UI.text },
  sub: { fontSize: 13, color: UI.textMuted, marginTop: 2 },
  photo: { alignItems: 'center', marginTop: 20 },
  link: { fontSize: 13, fontWeight: '800', color: Product.blue },
  logout: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 50, borderRadius: 14,
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#F6CACA', marginTop: 24,
  },
  logoutText: { fontSize: 15, fontWeight: '700', color: Tone.error.fg },
});

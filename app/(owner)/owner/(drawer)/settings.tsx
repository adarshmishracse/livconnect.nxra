import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { UI } from '../../../../src/constants/colors';
import { ownerService, OwnerSettings } from '../../../../src/services/owner.service';
import { useOwnerMutation, useOwnerSettings } from '../../../../src/hooks/useOwner';
import { useUIStore } from '../../../../src/store/uiStore';
import { Input } from '../../../../src/components/ui/Input';
import { Button } from '../../../../src/components/ui/Button';
import { Chips, errorMessage } from '../../../../src/components/owner/kit';
import { Page, Card, SectionTitle, FieldLabel, SwitchRow, ImageField, ListCard, ListItem, QueryState } from '../../../../src/components/owner/ui';

type S = NonNullable<OwnerSettings['settings']>;
const DEFAULTS: Required<Pick<S, 'currency' | 'timezone'>> & S = {
  currency: 'INR', timezone: 'Asia/Kolkata', app_name: 'LivConnect', business_phone: '', business_email: '', business_address: '',
  rules: { membership: '', renewal: '', cancellation: '', payment_adjustment: '' },
  attendance: { gps_verification: true, default_radius_m: 150, checkin_window_minutes: 30, allow_manual: true },
  security: { min_password_length: 8, session_days: 7 },
};

export default function SettingsScreen() {
  const router = useRouter();
  const toast = useUIStore(s => s.addToast);
  const q = useOwnerSettings();
  const [name, setName] = useState('');
  const [logo, setLogo] = useState<string | null>(null);
  const [st, setSt] = useState<S>(DEFAULTS);
  useEffect(() => {
    if (!q.data) return;
    const v = q.data.settings ?? {};
    setName(q.data.name ?? '');
    setLogo(q.data.logo_url ?? v.logo_url ?? null);
    setSt({
      ...DEFAULTS, ...v,
      rules: { ...DEFAULTS.rules, ...(v.rules ?? {}) },
      attendance: { ...DEFAULTS.attendance, ...(v.attendance ?? {}) },
      security: { ...DEFAULTS.security, ...(v.security ?? {}) },
    });
  }, [q.data]);
  const set = <K extends keyof S>(k: K, v: S[K]) => setSt(p => ({ ...p, [k]: v }));
  const rule = (k: keyof NonNullable<S['rules']>, v: string) => setSt(p => ({ ...p, rules: { ...p.rules, [k]: v } }));
  const att = (k: keyof NonNullable<S['attendance']>, v: any) => setSt(p => ({ ...p, attendance: { ...p.attendance, [k]: v } }));
  const sec = (k: keyof NonNullable<S['security']>, v: number) => setSt(p => ({ ...p, security: { ...p.security, [k]: v } }));

  const save = useOwnerMutation((d: OwnerSettings) => ownerService.updateSettings(d));
  const submit = () => {
    if (st.business_email && !/^\S+@\S+\.\S+$/.test(st.business_email)) return toast({ type: 'error', message: 'Enter a valid business email' });
    save.mutate({ name: name.trim() || undefined, logo_url: logo, settings: { ...st, logo_url: logo } },
      { onSuccess: () => toast({ type: 'success', message: 'Settings saved' }), onError: e => toast({ type: 'error', message: errorMessage(e) }) });
  };

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <QueryState query={q} skeleton={6}>
        <SectionTitle title="General" />
        <Card>
          <ImageField label="Business logo" value={logo} onChange={setLogo} />
          <Input label="Business name" icon="briefcase-outline" value={name} onChangeText={setName} placeholder="e.g. Demo Library Group" />
          <Input label="Application name" value={st.app_name ?? ''} onChangeText={v => set('app_name', v)} placeholder="LivConnect" />
          <Input label="Business phone" icon="call-outline" keyboardType="phone-pad" value={st.business_phone ?? ''} onChangeText={v => set('business_phone', v)} />
          <Input label="Business email" icon="mail-outline" keyboardType="email-address" autoCapitalize="none" value={st.business_email ?? ''} onChangeText={v => set('business_email', v)} />
          <Input label="Business address" icon="location-outline" value={st.business_address ?? ''} onChangeText={v => set('business_address', v)} />
          <FieldLabel text="Currency" />
          <Chips value={st.currency ?? 'INR'} onChange={v => set('currency', v)} options={[{ label: '₹ INR', value: 'INR' }]} />
          <View style={{ height: 12 }} />
          <FieldLabel text="Time zone" />
          <Chips value={st.timezone ?? 'Asia/Kolkata'} onChange={v => set('timezone', v)} options={[{ label: 'India (IST)', value: 'Asia/Kolkata' }]} />
        </Card>

        <SectionTitle title="Business rules" />
        <Card>
          <Text style={s.hint}>Students see these rules on library pages before booking.</Text>
          <Input label="Membership rules" multiline numberOfLines={3} value={st.rules?.membership ?? ''} onChangeText={v => rule('membership', v)} placeholder="e.g. Membership is valid only for the booked shift." />
          <Input label="Renewal rules" multiline numberOfLines={3} value={st.rules?.renewal ?? ''} onChangeText={v => rule('renewal', v)} placeholder="e.g. Renew before expiry to keep your seat." />
          <Input label="Booking cancellation rules" multiline numberOfLines={3} value={st.rules?.cancellation ?? ''} onChangeText={v => rule('cancellation', v)} placeholder="e.g. Pending requests can be cancelled any time." />
          <Input label="Payment adjustment rules" multiline numberOfLines={3} value={st.rules?.payment_adjustment ?? ''} onChangeText={v => rule('payment_adjustment', v)} placeholder="e.g. Fees are paid at the library desk." />
        </Card>

        <SectionTitle title="Attendance" />
        <Card>
          <SwitchRow label="GPS verification" hint="Students must be inside the library radius to check in" value={!!st.attendance?.gps_verification} onChange={v => att('gps_verification', v)} />
          <SwitchRow label="Manual attendance" hint="Librarians may record attendance by hand" value={!!st.attendance?.allow_manual} onChange={v => att('allow_manual', v)} last />
          <View style={{ height: 10 }} />
          <FieldLabel text="Default attendance radius" />
          <Chips value={String(st.attendance?.default_radius_m ?? 150)} onChange={v => att('default_radius_m', Number(v))}
            options={[50, 100, 150, 250, 500].map(r => ({ label: `${r} m`, value: String(r) }))} />
          <View style={{ height: 12 }} />
          <FieldLabel text="Check-in opens before the shift" />
          <Chips value={String(st.attendance?.checkin_window_minutes ?? 30)} onChange={v => att('checkin_window_minutes', Number(v))}
            options={[15, 30, 45, 60].map(m => ({ label: `${m} min`, value: String(m) }))} />
        </Card>

        <SectionTitle title="Security" />
        <Card>
          <FieldLabel text="Minimum password length" />
          <Chips value={String(st.security?.min_password_length ?? 8)} onChange={v => sec('min_password_length', Number(v))}
            options={[8, 10, 12].map(n => ({ label: `${n} characters`, value: String(n) }))} />
          <View style={{ height: 12 }} />
          <FieldLabel text="Stay signed in for" />
          <Chips value={String(st.security?.session_days ?? 7)} onChange={v => sec('session_days', Number(v))}
            options={[1, 7, 30].map(n => ({ label: `${n} day${n > 1 ? 's' : ''}`, value: String(n) }))} />
        </Card>
        <ListCard style={{ marginTop: 12 }}>
          <ListItem icon="phone-portrait-outline" title="Active devices & sessions" meta="See where you're signed in and sign out other devices" onPress={() => router.push('/owner/profile' as any)} />
          <ListItem icon="shield-checkmark-outline" tone="purple" title="Role permissions" meta="Owner: everything · Librarian: daily work at assigned library · Student: own data only" last />
        </ListCard>

        <Button label="Save settings" onPress={submit} loading={save.isPending} style={{ marginTop: 22 }} />
      </QueryState>
    </Page>
  );
}

const s = StyleSheet.create({ hint: { fontSize: 12, color: UI.textMuted, marginBottom: 12 } });

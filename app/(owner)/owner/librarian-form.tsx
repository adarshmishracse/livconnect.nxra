import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Share, Platform } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI } from '../../../src/constants/colors';
import { ownerService } from '../../../src/services/owner.service';
import { useLibrarian, useLibraries, useOwnerMutation } from '../../../src/hooks/useOwner';
import { useUIStore } from '../../../src/store/uiStore';
import { Input } from '../../../src/components/ui/Input';
import { Button } from '../../../src/components/ui/Button';
import { Chips, errorMessage, todayISO, Note } from '../../../src/components/owner/kit';
import { Page, ScreenHeader, Card, SectionTitle, ImageField, FieldLabel, Loading } from '../../../src/components/owner/ui';

export default function LibrarianForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const toast = useUIStore(s => s.addToast);
  const libs = useLibraries();
  const existing = useLibrarian(id);
  const [f, setF] = useState({
    full_name: '', phone: '', email: '', password: '', avatar_url: null as string | null, employee_id: '',
    library_id: '', joining_date: todayISO(), is_active: true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<{ name: string; phone: string; password: string } | null>(null);
  const set = (k: keyof typeof f, v: any) => setF(p => ({ ...p, [k]: v }));

  useEffect(() => { if (!id && !f.library_id && libs.data?.[0]) set('library_id', libs.data[0].id); }, [libs.data]);
  useEffect(() => {
    const l = existing.data;
    if (!l) return;
    setF(p => ({ ...p, full_name: l.full_name, phone: l.phone, email: l.email ?? '', avatar_url: l.avatar_url ?? null, employee_id: l.employee_id ?? '',
      library_id: l.library_id ?? '', joining_date: l.joining_date?.slice(0, 10) ?? '', is_active: l.is_active }));
  }, [existing.data]);

  const save = useOwnerMutation((d: Record<string, any>) => (id ? ownerService.updateLibrarian(id, d) : ownerService.createLibrarian(d)));

  const submit = () => {
    const e: Record<string, string> = {};
    if (f.full_name.trim().length < 2) e.full_name = 'Enter the full name';
    const phone = f.phone.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(phone)) e.phone = 'Enter a valid 10-digit mobile number';
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email)) e.email = 'Enter a valid email';
    if (!id && f.password.length < 8) e.password = 'At least 8 characters';
    if (!f.library_id) e.library_id = 'Choose a library';
    if (f.joining_date && !/^\d{4}-\d{2}-\d{2}$/.test(f.joining_date)) e.joining_date = 'Use YYYY-MM-DD';
    setErrors(e);
    if (Object.keys(e).length) return;
    const body: Record<string, any> = {
      full_name: f.full_name.trim(), phone, email: f.email.trim() || null, avatar_url: f.avatar_url, employee_id: f.employee_id.trim() || null,
      library_id: f.library_id, joining_date: f.joining_date || null, is_active: f.is_active,
    };
    if (!id) body.password = f.password;
    save.mutate(body, {
      onSuccess: () => {
        if (id) { toast({ type: 'success', message: 'Librarian updated' }); router.back(); }
        else setCreated({ name: body.full_name, phone, password: f.password });
      },
      onError: err => toast({ type: 'error', message: errorMessage(err) }),
    });
  };

  if (created) {
    const text = `LivConnect librarian login\nName: ${created.name}\nMobile (login ID): ${created.phone}\nPassword: ${created.password}`;
    return (
      <View style={{ flex: 1 }}>
        <ScreenHeader title="Librarian created" />
        <Page>
          <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
            <View style={s.ok}><Ionicons name="checkmark" size={32} color="#fff" /></View>
            <Text style={s.okTitle}>{created.name} can log in now</Text>
            <Text style={s.okText}>Share these details once. The password is not shown again.</Text>
            <View style={s.cred}>
              <Text style={s.credLabel}>Mobile (login ID)</Text><Text style={s.credValue}>{created.phone}</Text>
              <Text style={[s.credLabel, { marginTop: 10 }]}>Password</Text><Text style={s.credValue}>{created.password}</Text>
            </View>
          </Card>
          <View style={{ gap: 10, marginTop: 20 }}>
            {Platform.OS !== 'web' && <Button label="Share login details" icon="share-outline" onPress={() => Share.share({ message: text })} />}
            <Button label="Done" variant="secondary" onPress={() => router.replace('/owner/librarians' as any)} />
          </View>
        </Page>
      </View>
    );
  }

  if (id && existing.isLoading) return <><ScreenHeader title="Edit librarian" /><Loading /></>;

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={id ? 'Edit librarian' : 'Create librarian'} />
      <Page>
        <Card>
          <ImageField label="Profile photo" value={f.avatar_url} onChange={v => set('avatar_url', v)} round />
          <Input label="Full name" required icon="person-outline" value={f.full_name} onChangeText={v => set('full_name', v)} placeholder="Librarian's name" error={errors.full_name} />
          <Input label="Mobile number (login ID)" required icon="call-outline" keyboardType="phone-pad" value={f.phone} onChangeText={v => set('phone', v)} placeholder="10-digit mobile" maxLength={14} error={errors.phone} />
          <Input label="Email" icon="mail-outline" keyboardType="email-address" autoCapitalize="none" value={f.email} onChangeText={v => set('email', v)} placeholder="Optional" error={errors.email} />
          {!id && <Input label="Password" required icon="lock-closed-outline" isPassword value={f.password} onChangeText={v => set('password', v)} placeholder="At least 8 characters" error={errors.password} />}
          <Input label="Employee ID" icon="pricetag-outline" value={f.employee_id} onChangeText={v => set('employee_id', v)} placeholder="Optional, e.g. EMP-014" />
          <Input label="Joining date" icon="calendar-outline" value={f.joining_date} onChangeText={v => set('joining_date', v)} placeholder="YYYY-MM-DD" maxLength={10} error={errors.joining_date} />
        </Card>
        <SectionTitle title="Assigned library" />
        <Card>
          <Chips value={f.library_id} onChange={v => set('library_id', v)} options={(libs.data ?? []).map(l => ({ label: l.name, value: l.id }))} />
          {!!errors.library_id && <Text style={s.err}>{errors.library_id}</Text>}
          <View style={{ height: 14 }} />
          <FieldLabel text="Account status" />
          <Chips value={f.is_active ? 'active' : 'inactive'} onChange={v => set('is_active', v === 'active')} options={[{ label: 'Active', value: 'active' }, { label: 'Inactive', value: 'inactive' }]} />
        </Card>
        {!id && <View style={{ marginTop: 14 }}><Note text="The librarian logs in with this mobile number and password, and only sees the library you assign." /></View>}
        <Button label={id ? 'Save changes' : 'Create librarian'} onPress={submit} loading={save.isPending} style={{ marginTop: 22 }} />
      </Page>
    </View>
  );
}

const s = StyleSheet.create({
  err: { fontSize: 11, color: UI.danger, marginTop: 6 },
  ok: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#16A34A', justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  okTitle: { fontSize: 18, fontWeight: '800', color: UI.text, textAlign: 'center' },
  okText: { fontSize: 13, color: UI.textMuted, textAlign: 'center', marginTop: 6 },
  cred: { alignSelf: 'stretch', backgroundColor: Product.bg, borderRadius: 14, padding: 16, marginTop: 18 },
  credLabel: { fontSize: 12, color: UI.textMuted, fontWeight: '600' },
  credValue: { fontSize: 18, fontWeight: '800', color: UI.text, marginTop: 2, letterSpacing: 0.5 },
});

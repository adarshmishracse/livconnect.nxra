import React, { useState } from 'react';
import { View, Text, StyleSheet, Share } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Page, PageHeader, SectionCard, Field, ActionButton, FileUploadButton, Note, errorMessage, fmtDate,
} from '../../../src/components/common';
import { Product, Tone, UI } from '../../../src/constants/colors';
import { useUIStore } from '../../../src/store/uiStore';
import { librarianService as svc } from '../../../src/services/librarian.service';
import { useLibMutation, useLibrarianLibrary } from '../../../src/hooks/useLibrarian';
import { FreeSeatPicker, PlanChips, ShiftChips } from '../../../src/components/librarian/kit';

const MOBILE = /^(\+?91)?[6-9]\d{9}$/;

/** L3 "Add student": account + profile; seat, shift and plan are optional (all three together). */
export default function StudentAdd() {
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const [f, setF] = useState({
    full_name: '', phone: '', email: '', avatar_url: '', education: '', school_college: '', course: '',
    emergency_contact_name: '', emergency_contact_phone: '',
  });
  const [assign, setAssign] = useState(false);
  const [plan, setPlan] = useState<string | null>(null);
  const [shift, setShift] = useState<string | null>(null);
  const [seat, setSeat] = useState<{ id: string; seat_number: string } | null>(null);
  const [touched, setTouched] = useState(false);
  const [done, setDone] = useState<any>(null);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const errors = {
    full_name: f.full_name.trim().length < 2 ? 'Enter the full name' : null,
    phone: !MOBILE.test(f.phone.replace(/[\s-]/g, '')) ? 'Enter a valid 10-digit mobile number' : null,
    email: f.email && !/^\S+@\S+\.\S+$/.test(f.email) ? 'Enter a valid email' : null,
    seat: assign && !(plan && shift && seat) ? 'Choose plan, shift and seat' : null,
  };
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);

  const save = useLibMutation(() => svc.addStudent({
    library_id: libraryId, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v.trim() !== '')),
    phone: f.phone.replace(/[\s-]/g, ''),
    ...(assign ? { plan_id: plan, shift_id: shift, seat_id: seat?.id } : {}),
  }));

  const submit = () => {
    setTouched(true);
    if (Object.values(errors).some(Boolean)) return;
    save.mutate(undefined, {
      onSuccess: (r) => { toast({ type: 'success', message: 'Student added' }); setDone(r); },
      onError: (e) => toast({ type: 'error', message: errorMessage(e) }),
    });
  };

  if (done) {
    return (
      <Page header={<PageHeader title="Student added" showBack={false} />}>
        <View style={styles.doneIcon}><Ionicons name="checkmark" size={36} color="#fff" /></View>
        <Text style={styles.doneTitle}>{done.student?.name}</Text>
        <Text style={styles.doneSub}>Student ID {done.student?.student_id}</Text>
        {done.membership && (
          <SectionCard title="Seat assigned">
            <Text style={styles.line}>Seat {done.membership.seat_number}</Text>
            <Text style={styles.lineMuted}>{fmtDate(done.membership.start_date, true)} – {fmtDate(done.membership.end_date, true)} · fee recorded as outstanding</Text>
          </SectionCard>
        )}
        {done.login ? (
          <SectionCard title="Login details (shown once)">
            <Text style={styles.line}>Mobile: {done.login.identifier}</Text>
            <Text style={styles.line}>Temporary password: <Text style={styles.pw}>{done.login.temporary_password}</Text></Text>
            <Note text="Share these with the student. They can change the password from their profile." />
            <ActionButton label="Share login details" icon="share-social-outline" variant="secondary" style={{ marginTop: 12 }}
              onPress={() => Share.share({ message: `LivConnect login\nMobile: ${done.login.identifier}\nPassword: ${done.login.temporary_password}` })} />
          </SectionCard>
        ) : <Note text="This student already had a LivConnect account, so they keep their existing password." />}
        <View style={styles.doneActions}>
          <ActionButton label="Open student" style={{ flex: 1 }} onPress={() => router.replace(`/librarian/student/${done.student.id}` as any)} />
          <ActionButton label="Add another" variant="secondary" style={{ flex: 1 }} onPress={() => { setDone(null); setTouched(false); setF({ full_name: '', phone: '', email: '', avatar_url: '', education: '', school_college: '', course: '', emergency_contact_name: '', emergency_contact_phone: '' }); setSeat(null); }} />
        </View>
      </Page>
    );
  }

  return (
    <Page header={<PageHeader title="Add student" fallbackHref="/librarian/students" />}>
      <View style={styles.photo}>
        <FileUploadButton variant="avatar" value={f.avatar_url} label="Profile photo" onUploaded={(u) => set('avatar_url', u)} onRemove={() => set('avatar_url', '')} />
      </View>
      <SectionCard title="Personal details" style={{ marginTop: 6 }}>
        <Field label="Full name" required icon="person-outline" value={f.full_name} onChangeText={(v) => set('full_name', v)} error={err('full_name')} />
        <Field label="Mobile number" required icon="call-outline" keyboardType="phone-pad" value={f.phone} onChangeText={(v) => set('phone', v)} error={err('phone')} />
        <Field label="Email" icon="mail-outline" keyboardType="email-address" autoCapitalize="none" value={f.email} onChangeText={(v) => set('email', v)} error={err('email')} />
      </SectionCard>
      <SectionCard title="Education">
        <Field label="Education" icon="school-outline" placeholder="e.g. Graduate" value={f.education} onChangeText={(v) => set('education', v)} />
        <Field label="School / college" icon="business-outline" value={f.school_college} onChangeText={(v) => set('school_college', v)} />
        <Field label="Course" icon="book-outline" placeholder="e.g. UPSC prep" value={f.course} onChangeText={(v) => set('course', v)} />
      </SectionCard>
      <SectionCard title="Emergency contact">
        <Field label="Name" icon="person-outline" value={f.emergency_contact_name} onChangeText={(v) => set('emergency_contact_name', v)} />
        <Field label="Phone" icon="call-outline" keyboardType="phone-pad" value={f.emergency_contact_phone} onChangeText={(v) => set('emergency_contact_phone', v)} />
      </SectionCard>

      <SectionCard title="Membership, seat & shift">
        {!assign ? (
          <>
            <Text style={styles.lineMuted}>Optional — you can also assign a seat later from Seat Management.</Text>
            <ActionButton label="Assign seat now" icon="apps-outline" variant="secondary" style={{ marginTop: 12 }} onPress={() => setAssign(true)} />
          </>
        ) : (
          <>
            <Text style={styles.step}>Membership plan</Text>
            <PlanChips value={plan} onChange={setPlan} />
            <Text style={styles.step}>Shift</Text>
            <ShiftChips value={shift} onChange={(v) => { setShift(v); setSeat(null); }} />
            <Text style={styles.step}>Seat {seat ? `· ${seat.seat_number}` : ''}</Text>
            <FreeSeatPicker shiftId={shift} value={seat?.id} onChange={(s) => setSeat(s)} />
            {!!err('seat') && <Text style={styles.err}>{err('seat')}</Text>}
            <Note text="The fee comes from the owner's pricing and is saved as the agreed fee." />
            <ActionButton label="Don't assign now" variant="ghost" onPress={() => { setAssign(false); setSeat(null); }} />
          </>
        )}
      </SectionCard>

      <ActionButton label="Add student" icon="person-add-outline" onPress={submit} loading={save.isPending} style={{ marginTop: 22 }} />
    </Page>
  );
}

const styles = StyleSheet.create({
  photo: { alignItems: 'center', marginBottom: 6 },
  step: { fontSize: 13, fontWeight: '800', color: UI.textBody, marginTop: 14, marginBottom: 8 },
  err: { fontSize: 11.5, color: UI.danger, marginTop: 8 },
  line: { fontSize: 15, fontWeight: '700', color: UI.text, marginBottom: 6 },
  lineMuted: { fontSize: 13, color: UI.textMuted, lineHeight: 19 },
  pw: { color: Product.blue, fontWeight: '800', letterSpacing: 1 },
  doneIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: Tone.success.fg, alignSelf: 'center', justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  doneTitle: { fontSize: 22, fontWeight: '800', color: UI.text, textAlign: 'center', marginTop: 14 },
  doneSub: { fontSize: 14, color: UI.textMuted, textAlign: 'center', marginTop: 4 },
  doneActions: { flexDirection: 'row', gap: 12, marginTop: 22 },
});

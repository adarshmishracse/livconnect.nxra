import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Page, PageHeader, SectionCard, Field, ActionButton, FileUploadButton, QueryState, errorMessage } from '../../../src/components/common';
import { useUIStore } from '../../../src/store/uiStore';
import { librarianService as svc } from '../../../src/services/librarian.service';
import { useDetail, useLibMutation } from '../../../src/hooks/useLibrarian';

/** Edit a student's profile (mobile number is the login ID and is not editable here). */
export default function StudentEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const q = useDetail('student', id, svc.student);
  const [f, setF] = useState({
    full_name: '', email: '', avatar_url: '', education: '', school_college: '', course: '', emergency_contact_name: '', emergency_contact_phone: '',
  });
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    const p = q.data?.personal;
    if (p) setF({
      full_name: p.name ?? '', email: p.email ?? '', avatar_url: p.photo ?? '', education: p.education ?? '', school_college: p.school_college ?? '',
      course: p.course ?? '', emergency_contact_name: p.emergency_contact?.name ?? '', emergency_contact_phone: p.emergency_contact?.phone ?? '',
    });
  }, [q.data]);

  const save = useLibMutation(() => svc.updateStudent(id!, { ...f, full_name: f.full_name.trim() }));
  const invalid = f.full_name.trim().length < 2;

  return (
    <Page header={<PageHeader title="Edit student" fallbackHref={`/librarian/student/${id}`} />}>
      <QueryState query={q}>
        <View style={styles.photo}>
          <FileUploadButton variant="avatar" value={f.avatar_url} label="Profile photo" onUploaded={(u) => set('avatar_url', u)} onRemove={() => set('avatar_url', '')} />
        </View>
        <SectionCard title="Personal details" style={{ marginTop: 6 }}>
          <Field label="Full name" required icon="person-outline" value={f.full_name} onChangeText={(v) => set('full_name', v)} error={invalid ? 'Enter the full name' : null} />
          <Field label="Mobile number" icon="call-outline" value={q.data?.personal?.mobile ?? ''} editable={false} hint="Mobile is the student's login ID." />
          <Field label="Email" icon="mail-outline" keyboardType="email-address" autoCapitalize="none" value={f.email} onChangeText={(v) => set('email', v)} />
        </SectionCard>
        <SectionCard title="Education">
          <Field label="Education" icon="school-outline" value={f.education} onChangeText={(v) => set('education', v)} />
          <Field label="School / college" icon="business-outline" value={f.school_college} onChangeText={(v) => set('school_college', v)} />
          <Field label="Course" icon="book-outline" value={f.course} onChangeText={(v) => set('course', v)} />
        </SectionCard>
        <SectionCard title="Emergency contact">
          <Field label="Name" icon="person-outline" value={f.emergency_contact_name} onChangeText={(v) => set('emergency_contact_name', v)} />
          <Field label="Phone" icon="call-outline" keyboardType="phone-pad" value={f.emergency_contact_phone} onChangeText={(v) => set('emergency_contact_phone', v)} />
        </SectionCard>
        <ActionButton label="Save changes" disabled={invalid} loading={save.isPending} style={{ marginTop: 22 }}
          onPress={() => save.mutate(undefined, {
            onSuccess: () => { toast({ type: 'success', message: 'Student updated' }); router.back(); },
            onError: (e) => toast({ type: 'error', message: errorMessage(e) }),
          })} />
      </QueryState>
    </Page>
  );
}

const styles = StyleSheet.create({ photo: { alignItems: 'center', marginBottom: 6 } });

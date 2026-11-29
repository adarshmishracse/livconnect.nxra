import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Page, PageHeader, SectionCard, Field, Segmented, ActionButton, Note, Avatar, todayISO, errorMessage } from '../../../src/components/common';
import { UI } from '../../../src/constants/colors';
import { useUIStore } from '../../../src/store/uiStore';
import { librarianService as svc } from '../../../src/services/librarian.service';
import { useLibMutation, useLibrarianLibrary } from '../../../src/hooks/useLibrarian';
import { ShiftChips, StudentPickerModal } from '../../../src/components/librarian/kit';

type Target = 'all' | 'shift' | 'students';

/** L14 create announcement: target all students, one shift, or chosen students; optional start and expiry dates. */
export default function AnnouncementNew() {
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [target, setTarget] = useState<Target>('all');
  const [shift, setShift] = useState<string | null>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [picker, setPicker] = useState(false);
  const [start, setStart] = useState('');
  const [expiry, setExpiry] = useState('');
  const [touched, setTouched] = useState(false);

  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const errors = {
    title: title.trim().length < 2 ? 'Enter a title' : null,
    message: message.trim().length < 2 ? 'Write the message' : null,
    target: target === 'shift' && !shift ? 'Choose a shift' : target === 'students' && !students.length ? 'Choose at least one student' : null,
    start: start && !DATE.test(start) ? 'Use YYYY-MM-DD' : null,
    expiry: expiry && (!DATE.test(expiry) || expiry <= (start || todayISO())) ? 'Must be a date after the start' : null,
  };
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);

  const save = useLibMutation(() => svc.createAnnouncement({
    library_id: libraryId, title: title.trim(), message: message.trim(),
    shift_id: target === 'shift' ? shift : undefined,
    member_ids: target === 'students' ? students.map((s) => s.id) : undefined,
    starts_at: start ? `${start}T08:00:00+05:30` : undefined,
    expires_at: expiry ? `${expiry}T23:59:00+05:30` : undefined,
  }));

  return (
    <Page header={<PageHeader title="Create announcement" fallbackHref="/librarian/announcements" />}>
      <SectionCard title="Message" style={{ marginTop: 0 }}>
        <Field label="Title" required icon="megaphone-outline" placeholder="e.g. Library closed on Sunday" value={title} onChangeText={setTitle} error={err('title')} />
        <Field label="Message" required multiline placeholder="What should students know?" value={message} onChangeText={setMessage} error={err('message')} />
      </SectionCard>
      <SectionCard title="Who should receive it?">
        <Segmented options={[{ label: 'All students', value: 'all' }, { label: 'A shift', value: 'shift' }, { label: 'Students', value: 'students' }]}
          value={target} onChange={(v) => setTarget(v as Target)} />
        <View style={{ marginTop: 14 }}>
          {target === 'shift' && <ShiftChips value={shift} onChange={setShift} />}
          {target === 'students' && (
            <>
              {students.map((s) => (
                <View key={s.id} style={styles.chosen}>
                  <Avatar name={s.name} size={30} />
                  <Text style={styles.chosenName}>{s.name}</Text>
                  <Pressable onPress={() => setStudents((p) => p.filter((x) => x.id !== s.id))} hitSlop={8}><Ionicons name="close-circle" size={20} color={UI.textFaint} /></Pressable>
                </View>
              ))}
              <ActionButton label="Add student" icon="person-add-outline" variant="secondary" onPress={() => setPicker(true)} />
            </>
          )}
          {target === 'all' && <Text style={styles.muted}>Every student with an active membership in this library.</Text>}
          {!!err('target') && <Text style={styles.err}>{err('target')}</Text>}
        </View>
      </SectionCard>
      <SectionCard title="Schedule (optional)">
        <View style={styles.row}>
          <Field label="Start date" placeholder="Today" value={start} onChangeText={setStart} error={err('start')} style={{ flex: 1 }} maxLength={10} />
          <Field label="Expiry date" placeholder="None" value={expiry} onChangeText={setExpiry} error={err('expiry')} style={{ flex: 1 }} maxLength={10} />
        </View>
        <Note text="Leave the start date empty to send now. Dates use YYYY-MM-DD." />
      </SectionCard>
      <ActionButton label={start ? 'Schedule announcement' : 'Send announcement'} icon="paper-plane-outline" style={{ marginTop: 22 }} loading={save.isPending}
        onPress={() => {
          setTouched(true);
          if (Object.values(errors).some(Boolean)) return;
          save.mutate(undefined, {
            onSuccess: () => { toast({ type: 'success', message: start ? 'Announcement scheduled' : 'Announcement sent' }); router.back(); },
            onError: (e) => toast({ type: 'error', message: errorMessage(e) }),
          });
        }} />
      <StudentPickerModal visible={picker} onClose={() => setPicker(false)} title="Add a student"
        onPick={(s) => setStudents((p) => (p.some((x) => x.id === s.id) ? p : [...p, s]))} />
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  muted: { fontSize: 13, color: UI.textMuted },
  err: { fontSize: 11.5, color: UI.danger, marginTop: 8 },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, marginBottom: 4 },
  chosenName: { flex: 1, fontSize: 14, fontWeight: '600', color: UI.text },
});

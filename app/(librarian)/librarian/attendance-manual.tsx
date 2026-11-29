import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Page, PageHeader, SectionCard, Field, ActionButton, Note, todayISO, errorMessage } from '../../../src/components/common';
import { UI } from '../../../src/constants/colors';
import { useUIStore } from '../../../src/store/uiStore';
import { librarianService as svc } from '../../../src/services/librarian.service';
import { useLibMutation } from '../../../src/hooks/useLibrarian';
import { PickedStudent, StudentPickerModal } from '../../../src/components/librarian/kit';

const nowHHMM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** Record attendance by hand when GPS check-in was not possible (allowed only if the owner permits manual attendance). */
export default function ManualAttendance() {
  const params = useLocalSearchParams<{ date?: string }>();
  const router = useRouter();
  const toast = useUIStore((s) => s.addToast);
  const [student, setStudent] = useState<any>(null);
  const [picker, setPicker] = useState(false);
  const [date, setDate] = useState(params.date ?? todayISO());
  const [time, setTime] = useState(nowHHMM());
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);

  const errors = {
    student: !student ? 'Choose a student' : null,
    date: !/^\d{4}-\d{2}-\d{2}$/.test(date) || date > todayISO() ? 'Use YYYY-MM-DD, not in the future' : null,
    time: !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? 'Use 24-hour HH:MM' : null,
    reason: reason.trim().length < 3 ? 'Explain why (min 3 characters)' : null,
  };
  const err = (k: keyof typeof errors) => (touched ? errors[k] : null);
  const save = useLibMutation(() => svc.manualAttendance({ member_id: student.id, date, time, reason: reason.trim() }));

  return (
    <Page header={<PageHeader title="Manual attendance" fallbackHref="/librarian/attendance" />}>
      <Note text="Use this only when a student could not check in with GPS. It is recorded as 'Manual' with your reason." />
      <SectionCard title="Student">
        <PickedStudent student={student} onChange={() => setPicker(true)} />
        {!!err('student') && <Text style={styles.err}>{err('student')}</Text>}
      </SectionCard>
      <SectionCard title="Check-in">
        <View style={styles.row}>
          <Field label="Date" required placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} error={err('date')} style={{ flex: 1.3 }} maxLength={10} />
          <Field label="Time" required placeholder="09:15" value={time} onChangeText={setTime} error={err('time')} style={{ flex: 1 }} maxLength={5} />
        </View>
        <Field label="Reason" required multiline placeholder="e.g. Phone GPS not working" value={reason} onChangeText={setReason} error={err('reason')} />
      </SectionCard>
      <ActionButton label="Record attendance" icon="checkmark" style={{ marginTop: 22 }} loading={save.isPending}
        onPress={() => {
          setTouched(true);
          if (Object.values(errors).some(Boolean)) return;
          save.mutate(undefined, {
            onSuccess: () => { toast({ type: 'success', message: `Attendance recorded for ${student.name}` }); router.back(); },
            onError: (e) => toast({ type: 'error', message: errorMessage(e) }),
          });
        }} />
      <StudentPickerModal visible={picker} onClose={() => setPicker(false)} onPick={setStudent} />
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  err: { fontSize: 11.5, color: UI.danger, marginTop: 8 },
});

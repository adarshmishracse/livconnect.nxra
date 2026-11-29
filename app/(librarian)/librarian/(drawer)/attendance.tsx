import React, { useState } from 'react';
import { View, Text, StyleSheet, Modal, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Page, SearchBox, FilterChips, ListCard, ListRow, EmptyState, QueryState, ExportButton, ActionButton, ConfirmSheet, Field, StatusPill,
  fmtDate, fmtClock, addDays, todayISO, errorMessage,
} from '../../../../src/components/common';
import { Product, Tone, UI, CardShadow } from '../../../../src/constants/colors';
import { useUIStore } from '../../../../src/store/uiStore';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useLibList, useLibMutation, useLibrarianLibrary } from '../../../../src/hooks/useLibrarian';
import { InfoLine, LibrarySwitcher, ShiftChips, label } from '../../../../src/components/librarian/kit';

const STATUS = ['', 'present', 'absent', 'late'] as const;
const VERIFY = ['', 'gps_verified', 'gps_failed', 'manual'] as const;

/** L8: GPS-verified check-ins (no check-out), filters, verification details, manual attendance and corrections. */
export default function AttendanceScreen() {
  const router = useRouter();
  const libraryId = useLibrarianLibrary((s) => s.libraryId);
  const [date, setDate] = useState(todayISO());
  const [student, setStudent] = useState('');
  const [shift, setShift] = useState('');
  const [status, setStatus] = useState('');
  const [verification, setVerification] = useState('');
  const [open, setOpen] = useState<any>(null);
  const params = { date, student: student.trim() || undefined, shift_id: shift || undefined, status: status || undefined, verification: verification || undefined };
  const q = useLibList('attendance', svc.attendance, params);
  const items = q.data?.items ?? [];
  const summary = q.data?.raw?.summary ?? {};
  const isToday = date === todayISO();

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <LibrarySwitcher />
      <View style={styles.dateBar}>
        <Pressable onPress={() => setDate(addDays(date, -1))} style={styles.nav}><Ionicons name="chevron-back" size={20} color={UI.text} /></Pressable>
        <View style={{ alignItems: 'center', flex: 1 }}>
          <Text style={styles.date}>{isToday ? 'Today' : fmtDate(date, true)}</Text>
          {!isToday && <Pressable onPress={() => setDate(todayISO())}><Text style={styles.todayLink}>Back to today</Text></Pressable>}
        </View>
        <Pressable onPress={() => !isToday && setDate(addDays(date, 1))} style={[styles.nav, isToday && { opacity: 0.3 }]}><Ionicons name="chevron-forward" size={20} color={UI.text} /></Pressable>
      </View>

      <View style={styles.summary}>
        {([['present', 'Present', Tone.success], ['absent', 'Absent', Tone.error], ['gps_failed', 'GPS failed', Tone.warning]] as const).map(([k, l, t]) => (
          <View key={k} style={[styles.sumCell, { backgroundColor: t.bg }]}>
            <Text style={[styles.sumNum, { color: t.fg }]}>{(summary[k] ?? 0) + (k === 'present' ? summary.late ?? 0 : 0)}</Text>
            <Text style={styles.sumLabel}>{l}</Text>
          </View>
        ))}
      </View>

      <SearchBox value={student} onChangeText={setStudent} placeholder="Search student name or ID" style={{ marginTop: 14 }} />
      <View style={{ gap: 10, marginTop: 12 }}>
        <ShiftChips value={shift} onChange={setShift} allLabel="All shifts" />
        <FilterChips options={STATUS.map((s) => ({ label: s ? label(s) : 'All statuses', value: s }))} value={status} onChange={setStatus} />
        <FilterChips options={VERIFY.map((s) => ({ label: s ? label(s) : 'Any verification', value: s }))} value={verification} onChange={setVerification} />
      </View>

      <View style={styles.tools}>
        <ActionButton label="Manual attendance" icon="add" variant="secondary" style={{ flex: 1 }} onPress={() => router.push(`/librarian/attendance-manual?date=${date}` as any)} />
      </View>
      <ExportButton path="/librarian/attendance" params={{ library_id: libraryId, ...params }} baseName={`attendance-${date}`} />

      <View style={{ height: 14 }} />
      <QueryState query={q} skeletonRows={6}>
        {items.length ? (
          <ListCard>
            {items.map((a: any, i: number) => (
              <ListRow
                key={a.id ?? `absent-${a.member_id}-${a.shift_id}`}
                avatar={{ name: a.student_name }}
                title={a.student_name}
                subtitle={`${a.student_id} · ${a.shift ?? ''}`}
                meta={a.verification === 'gps_failed' ? a.failure_reason : a.distance_m != null ? `${Math.round(a.distance_m)} m from library` : a.correction_reason ? `Corrected: ${a.correction_reason}` : null}
                value={a.check_in_time ? fmtClock(a.check_in_time) : null}
                status={a.verification === 'gps_failed' ? 'gps_failed' : a.status}
                onPress={a.id ? () => setOpen(a) : undefined}
                last={i === items.length - 1}
              />
            ))}
          </ListCard>
        ) : <EmptyState icon="location-outline" title="No attendance for this day" message="Students mark check-in from their phone when they are inside the library." />}
      </QueryState>

      <AttendanceSheet record={open} onClose={() => setOpen(null)} onHistory={(memberId) => { setOpen(null); router.push(`/librarian/student/${memberId}` as any); }} />
    </Page>
  );
}

function AttendanceSheet({ record, onClose, onHistory }: { record: any; onClose: () => void; onHistory: (memberId: string) => void }) {
  const toast = useUIStore((s) => s.addToast);
  const [fix, setFix] = useState(false);
  const [time, setTime] = useState('');
  const correct = useLibMutation((reason: string) => svc.correctAttendance(record.id, { check_in_time: time, correction_reason: reason }));
  const a = record;
  return (
    <Modal visible={!!a} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      {a && (
        <View style={styles.sheet}>
          <View style={styles.sheetHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>{a.student_name}</Text>
              <Text style={styles.sheetSub}>{a.student_id} · {fmtDate(a.date, true)} · {a.shift ?? ''}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.close}><Ionicons name="close" size={22} color={UI.text} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
            <View style={[styles.verify, { backgroundColor: a.verification === 'gps_failed' ? Tone.error.bg : Tone.success.bg }]}>
              <Ionicons name={a.verification === 'gps_failed' ? 'close-circle' : a.verification === 'manual' ? 'create' : 'checkmark-circle'} size={22}
                color={a.verification === 'gps_failed' ? Tone.error.fg : Tone.success.fg} />
              <Text style={[styles.verifyText, { color: a.verification === 'gps_failed' ? Tone.error.fg : Tone.success.fg }]}>
                {a.verification === 'gps_failed' ? 'Location verification failed' : a.verification === 'manual' ? 'Recorded manually' : 'Verified by GPS'}
              </Text>
            </View>
            <View style={[styles.card, { marginTop: 14 }]}>
              <InfoLine label="Check-in time" value={fmtClock(a.check_in_time)} strong />
              <InfoLine label="Attendance status" value={<StatusPill status={a.status} label={label(a.status)} />} />
              <InfoLine label="Latitude, longitude" value={a.latitude != null ? `${a.latitude.toFixed(5)}, ${a.longitude.toFixed(5)}` : '—'} />
              <InfoLine label="Distance from library" value={a.distance_m != null ? `${Math.round(a.distance_m)} m` : '—'} />
              <InfoLine label="GPS accuracy" value={a.accuracy_m != null ? `±${Math.round(a.accuracy_m)} m` : '—'} />
              <InfoLine label="Verification result" value={label(a.verification)} last={!a.failure_reason && !a.correction_reason} />
              {!!a.failure_reason && <InfoLine label="Failure reason" value={a.failure_reason} last={!a.correction_reason} />}
              {!!a.correction_reason && <InfoLine label="Correction" value={`${a.correction_reason}${a.original_check_in_time ? ` (was ${fmtClock(a.original_check_in_time)})` : ''}`} last />}
            </View>
            <View style={styles.sheetActions}>
              <ActionButton label="Correct check-in" icon="create-outline" style={{ flex: 1 }} onPress={() => { setTime(''); setFix(true); }} />
              <ActionButton label="History" icon="time-outline" variant="secondary" style={{ flex: 1 }} onPress={() => onHistory(a.member_id)} />
            </View>
          </ScrollView>
          <ConfirmSheet visible={fix} title="Correct check-in time" message={a.verification === 'gps_failed' ? 'This also marks the student present (manual).' : undefined}
            confirmLabel="Save correction" icon="create-outline" inputLabel="Correction reason" inputRequired loading={correct.isPending}
            onConfirm={(reason) => {
              if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(time)) return toast({ type: 'warning', message: 'Enter the time as HH:MM' });
              correct.mutate(reason, { onSuccess: () => { toast({ type: 'success', message: 'Attendance corrected' }); setFix(false); onClose(); }, onError: (e) => toast({ type: 'error', message: errorMessage(e) }) });
            }}
            onClose={() => setFix(false)}>
            <View style={{ alignSelf: 'stretch', marginTop: 12 }}>
              <Field label="Check-in time (24h)" required placeholder="09:15" value={time} onChangeText={setTime} maxLength={5} />
            </View>
          </ConfirmSheet>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  dateBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 18, padding: 8, ...CardShadow },
  nav: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#F1F5FB', justifyContent: 'center', alignItems: 'center' },
  date: { fontSize: 16, fontWeight: '800', color: UI.text },
  todayLink: { fontSize: 12, fontWeight: '700', color: Product.blue, marginTop: 2 },
  summary: { flexDirection: 'row', gap: 8, marginTop: 14 },
  sumCell: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  sumNum: { fontSize: 22, fontWeight: '800' },
  sumLabel: { fontSize: 11.5, fontWeight: '700', color: UI.textMuted, marginTop: 2 },
  tools: { flexDirection: 'row', gap: 10, marginTop: 16, marginBottom: 10 },
  sheet: { flex: 1, backgroundColor: Product.bg, padding: 16, paddingTop: 20 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  sheetTitle: { fontSize: 19, fontWeight: '800', color: UI.text },
  sheetSub: { fontSize: 13, color: UI.textMuted, marginTop: 2 },
  close: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center', ...CardShadow },
  verify: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
  verifyText: { fontSize: 15, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 16, paddingVertical: 4, ...CardShadow },
  sheetActions: { flexDirection: 'row', gap: 10, marginTop: 18 },
});

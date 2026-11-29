import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Linking, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { Product, UI, Tone } from '../../../../src/constants/colors';
import { useAttendanceHistory, useAttendanceStatus, useCheckIn } from '../../../../src/hooks/useStudent';
import { CalendarMonth } from '../../../../src/components/common';
import type { AttendanceEntry } from '../../../../src/types/student.types';
import {
  StudentScreen, WhiteCard, SectionTitle, StatusPill, InfoLine, EmptyBlock, LoadingBlock, ErrorBlock,
  nameOf, fmtTime, fmtRange, fmtDate, titleCase,
} from '../../../../src/components/student/ui';

type Result = { ok: boolean; title: string; detail: string; entry?: AttendanceEntry };

export default function AttendanceScreen() {
  const status = useAttendanceStatus();
  const [monthKey, setMonthKey] = useState(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; });
  const history = useAttendanceHistory(monthKey);
  const checkIn = useCheckIn();
  const [perm, setPerm] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  const [locating, setLocating] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  React.useEffect(() => {
    Location.getForegroundPermissionsAsync().then((p) => setPerm(p.status === 'granted' ? 'granted' : p.canAskAgain === false ? 'denied' : 'unknown')).catch(() => {});
  }, []);

  const st = status.data;
  const today = st?.today ?? null;
  const checkedIn = !!today?.check_in_time && today?.verification !== 'gps_failed' && today?.status !== 'absent';

  const marks = useMemo(() => {
    const out: Record<string, string> = {};
    (history.data?.calendar ?? []).forEach((d) => { if (['present', 'absent', 'holiday'].includes(d.status)) out[d.date.slice(0, 10)] = d.status; });
    if (!history.data?.calendar) {
      (history.data?.items ?? []).forEach((e) => {
        const day = (e.attendance_date ?? e.date ?? '').slice(0, 10);
        if (day && e.status === 'present') out[day] = 'present';
      });
    }
    return out;
  }, [history.data]);

  const markCheckIn = async () => {
    setResult(null);
    setLocating(true);
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (p.status !== 'granted') {
        setPerm('denied');
        setResult({ ok: false, title: 'Location permission needed', detail: 'Allow location access so we can verify you are at the library.' });
        return;
      }
      setPerm('granted');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      checkIn.mutate(
        { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy ?? null },
        {
          onSuccess: (e) => {
            const failed = e.verification === 'gps_failed' || e.status === 'absent';
            setResult(failed
              ? { ok: false, title: 'Not verified', detail: e.failure_reason ?? e.message ?? 'You are not inside the library area.', entry: e }
              : { ok: true, title: 'Attendance marked', detail: `Checked in at ${fmtTime(e.check_in_time)} · GPS verified`, entry: e });
            history.refetch();
          },
          onError: (err: any) => {
            setResult({
              ok: false,
              title: err?.statusCode === 409 ? 'Already checked in' : err?.code === 'GPS_VERIFICATION_FAILED' ? 'Not verified' : err?.code === 'NOT_ELIGIBLE' ? 'Not eligible right now' : 'Check-in failed',
              detail: err?.message ?? 'Please try again.',
            });
            history.refetch();
            status.refetch();
          },
        },
      );
    } catch (err: any) {
      setResult({ ok: false, title: 'Could not get your location', detail: err?.message ?? 'Turn on GPS and try again.' });
    } finally {
      setLocating(false);
    }
  };

  const busy = locating || checkIn.isPending;
  const eligible = st?.eligible !== false;

  return (
    <StudentScreen title="Attendance" showBack={false} refreshing={status.isRefetching} onRefresh={() => { status.refetch(); history.refetch(); }}>
      {status.isLoading ? <LoadingBlock /> : status.isError ? <ErrorBlock onRetry={status.refetch} /> : (
        <>
          <WhiteCard>
            <InfoLine icon="library-outline" label="Library" value={st?.library_name ?? nameOf(st?.library) ?? '—'} />
            <InfoLine icon="time-outline" label="Shift" value={`${st?.shift_name ?? nameOf(st?.shift) ?? '—'}${st?.shift_start ? ` · ${fmtRange(st.shift_start, st.shift_end)}` : ''}`} />
            <InfoLine icon="card-outline" label="Membership" value={<StatusPill status={st?.membership_status ?? 'none'} />} />
            <InfoLine icon="shield-checkmark-outline" label="Eligibility" value={eligible ? 'Eligible now' : 'Not eligible'} />
            <InfoLine icon="navigate-outline" label="GPS permission" value={perm === 'granted' ? 'Allowed' : perm === 'denied' ? 'Blocked' : 'Not asked yet'} last />
            {!eligible && st?.reason ? <Text style={s.reason}>{st.reason}</Text> : null}
          </WhiteCard>

          <View style={s.mainCard}>
            <Text style={s.mainLabel}>Today's attendance</Text>
            <Text style={s.mainStatus}>{checkedIn ? `Checked in at ${fmtTime(today?.check_in_time)}` : 'Not checked in'}</Text>
            <Text style={s.mainHint}>
              {checkedIn
                ? `Verification: ${titleCase(today?.verification ?? 'gps_verified')}`
                : `Verify that you are near your registered library${st?.radius_m ? ` (within ${st.radius_m} m)` : ''} to mark attendance.`}
            </Text>
            <TouchableOpacity
              style={[s.checkBtn, (checkedIn || !eligible || busy) && s.checkBtnOff]}
              disabled={checkedIn || !eligible || busy}
              onPress={markCheckIn}
              activeOpacity={0.85}
            >
              {busy ? <ActivityIndicator color="#fff" /> : <Ionicons name={checkedIn ? 'checkmark-circle' : 'location'} size={22} color="#fff" />}
              <Text style={s.checkText}>{busy ? (locating ? 'Getting your location…' : 'Verifying…') : checkedIn ? 'Checked in' : 'Mark Check-in'}</Text>
            </TouchableOpacity>
            <Text style={s.gpsNote}>GPS location verification required</Text>
            {perm === 'denied' && Platform.OS !== 'web' ? (
              <TouchableOpacity onPress={() => Linking.openSettings()}><Text style={s.settingsLink}>Open settings to allow location</Text></TouchableOpacity>
            ) : null}
          </View>

          {result && (
            <View style={[s.result, { backgroundColor: result.ok ? Tone.success.bg : Tone.error.bg }]}>
              <Ionicons name={result.ok ? 'checkmark-circle' : 'alert-circle'} size={24} color={result.ok ? Tone.success.fg : Tone.error.fg} />
              <View style={{ flex: 1 }}>
                <Text style={[s.resultTitle, { color: result.ok ? Tone.success.fg : Tone.error.fg }]}>{result.title}</Text>
                <Text style={s.resultText}>{result.detail}</Text>
                {result.entry?.distance_m != null && (
                  <Text style={s.resultMeta}>
                    Distance {Math.round(result.entry.distance_m)} m{result.entry.accuracy_m != null ? ` · accuracy ±${Math.round(result.entry.accuracy_m)} m` : ''}
                  </Text>
                )}
              </View>
            </View>
          )}
        </>
      )}

      <SectionTitle title="Calendar" />
      <WhiteCard>
        <CalendarMonth
          month={monthKey}
          onMonthChange={setMonthKey}
          marks={marks}
          legend={[{ label: 'Present', mark: 'present' }, { label: 'Absent', mark: 'absent' }, { label: 'Holiday', mark: 'holiday' }]}
        />
      </WhiteCard>

      <SectionTitle title="History" />
      {history.isLoading ? <LoadingBlock /> : (history.data?.items ?? []).length === 0 ? (
        <WhiteCard><EmptyBlock icon="calendar-outline" title="No attendance this month" /></WhiteCard>
      ) : (
        <WhiteCard style={{ paddingVertical: 4 }}>
          {(history.data?.items ?? []).map((e, i, arr) => (
            <View key={e.id ?? i} style={[s.hRow, i < arr.length - 1 && s.hDivider]}>
              <View style={s.hDate}>
                <Text style={s.hDay}>{fmtDate(e.attendance_date ?? e.date, false)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.hTitle}>{e.check_in_time ? fmtTime(e.check_in_time) : '—'} · {e.shift_name ?? '—'}</Text>
                <Text style={s.hSub} numberOfLines={1}>{e.library_name ?? ''}{e.failure_reason ? ` · ${e.failure_reason}` : ''}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <StatusPill status={e.status} />
                {e.verification ? <Text style={s.verif}>{titleCase(e.verification)}</Text> : null}
              </View>
            </View>
          ))}
        </WhiteCard>
      )}
    </StudentScreen>
  );
}

const s = StyleSheet.create({
  reason: { fontSize: 12.5, color: Tone.warning.fg, marginTop: 8, lineHeight: 18 },
  mainCard: { backgroundColor: '#fff', borderRadius: 22, padding: 22, marginTop: 14, alignItems: 'center', borderWidth: 1, borderColor: '#E3EAF7' },
  mainLabel: { fontSize: 12, fontWeight: '800', color: UI.textMuted, textTransform: 'uppercase', letterSpacing: 0.6 },
  mainStatus: { fontSize: 21, fontWeight: '800', color: UI.text, marginTop: 6 },
  mainHint: { fontSize: 13, color: UI.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 19 },
  checkBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, alignSelf: 'stretch', height: 56, borderRadius: 16, backgroundColor: Product.blueBright, marginTop: 18 },
  checkBtnOff: { backgroundColor: '#94A3B8' },
  checkText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  gpsNote: { fontSize: 11.5, color: UI.textFaint, marginTop: 10, fontWeight: '600' },
  settingsLink: { fontSize: 13, color: Product.blue, fontWeight: '700', marginTop: 8 },
  result: { flexDirection: 'row', gap: 12, borderRadius: 16, padding: 14, marginTop: 12 },
  resultTitle: { fontSize: 15, fontWeight: '800' },
  resultText: { fontSize: 13, color: UI.textBody, marginTop: 3, lineHeight: 18 },
  resultMeta: { fontSize: 12, color: UI.textMuted, marginTop: 4 },
  legend: { flexDirection: 'row', gap: 16, justifyContent: 'center', marginTop: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1 },
  legendText: { fontSize: 12, color: UI.textBody, fontWeight: '600' },
  hRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  hDivider: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  hDate: { width: 56, height: 44, borderRadius: 12, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  hDay: { fontSize: 12.5, fontWeight: '800', color: Product.blue },
  hTitle: { fontSize: 14, fontWeight: '700', color: UI.text },
  hSub: { fontSize: 12, color: UI.textMuted, marginTop: 2 },
  verif: { fontSize: 10.5, color: UI.textMuted, fontWeight: '600' },
});

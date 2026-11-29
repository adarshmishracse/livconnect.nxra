import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { UI } from '../../../../src/constants/colors';
import { ownerService } from '../../../../src/services/owner.service';
import { useLibrarian, useLibraries, useOwnerMutation } from '../../../../src/hooks/useOwner';
import { useUIStore } from '../../../../src/store/uiStore';
import { Button } from '../../../../src/components/ui/Button';
import { Input } from '../../../../src/components/ui/Input';
import { Chips, confirmAction, errorMessage, fmtDate, inr } from '../../../../src/components/owner/kit';
import {
  Page, ScreenHeader, HeaderAction, Card, Avatar, Kpi, KpiGrid, InfoRow, SectionTitle, ListCard, ListItem, Sheet, Loading, ErrorView, StatusPill,
} from '../../../../src/components/owner/ui';
import { fileUrl } from '../../../../src/lib/api';

const when = (ts?: string | null) => (ts ? new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');

export default function LibrarianDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useUIStore(s => s.addToast);
  const q = useLibrarian(id);
  const libs = useLibraries();
  const [sheet, setSheet] = useState<'password' | 'library' | null>(null);
  const [pwd, setPwd] = useState('');
  const update = useOwnerMutation((d: Record<string, any>) => ownerService.updateLibrarian(id!, d));
  const reset = useOwnerMutation((p: string) => ownerService.resetLibrarianPassword(id!, p));

  if (q.isLoading) return <><ScreenHeader title="Librarian" /><Loading /></>;
  if (q.isError || !q.data) return <><ScreenHeader title="Librarian" /><ErrorView message={(q.error as Error)?.message} onRetry={q.refetch} /></>;
  const l = q.data;
  const st = l.stats ?? {};
  const done = (msg: string) => ({ onSuccess: () => { toast({ type: 'success', message: msg }); setSheet(null); setPwd(''); }, onError: (e: unknown) => toast({ type: 'error', message: errorMessage(e) }) });

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title="Librarian" right={<HeaderAction icon="create-outline" onPress={() => router.push(`/owner/librarian-form?id=${id}` as any)} />} />
      <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
        <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
          <Avatar name={l.full_name} url={fileUrl(l.avatar_url)} size={76} />
          <Text style={s.name}>{l.full_name}</Text>
          <Text style={s.meta}>{[l.employee_id, l.phone].filter(Boolean).join(' · ')}</Text>
          <View style={{ marginTop: 10 }}><StatusPill status={l.is_active ? 'active' : 'inactive'} /></View>
        </Card>

        <SectionTitle title="Work summary" />
        <KpiGrid>
          <Kpi label="Payments recorded" value={st.payments_recorded ?? 0} icon="cash-outline" tone="success" />
          <Kpi label="Collection handled" value={inr(st.collection_handled, true)} icon="wallet-outline" tone="success" />
          <Kpi label="Expenses submitted" value={st.expenses_submitted ?? 0} icon="receipt-outline" tone="warning" />
          <Kpi label="Students managed" value={st.students_managed ?? 0} icon="people-outline" tone="info" />
          <Kpi label="Booking approvals" value={st.booking_approvals ?? 0} icon="checkmark-done-outline" tone="purple" />
          <Kpi label="Expenses amount" value={inr((st as any).expenses_amount, true)} icon="cash-outline" tone="neutral" />
        </KpiGrid>

        <SectionTitle title="Personal details" />
        <Card style={{ paddingVertical: 4 }}>
          <InfoRow icon="call-outline" label="Mobile" value={l.phone} />
          <InfoRow icon="mail-outline" label="Email" value={l.email} />
          <InfoRow icon="business-outline" label="Library" value={l.library_name ?? 'Not assigned'} />
          <InfoRow icon="calendar-outline" label="Joined" value={l.joining_date ? fmtDate(l.joining_date, true) : '—'} />
          <InfoRow icon="log-in-outline" label="Last login" value={when(l.last_login_at)} last />
        </Card>

        <SectionTitle title="Login activity" />
        {l.sessions?.length ? (
          <ListCard>
            {l.sessions.slice(0, 6).map((ss, i, arr) => (
              <ListItem key={ss.id} icon="phone-portrait-outline" tone={ss.revoked_at ? 'neutral' : 'info'} title={ss.device || 'Unknown device'}
                meta={`Signed in ${when(ss.created_at)}`} meta2={ss.last_seen_at ? `Last seen ${when(ss.last_seen_at)}` : undefined}
                pill={{ label: ss.revoked_at ? 'Signed out' : 'Active', tone: ss.revoked_at ? 'neutral' : 'success' }} last={i === arr.length - 1} />
            ))}
          </ListCard>
        ) : <Card><Text style={s.muted}>No logins yet.</Text></Card>}

        <SectionTitle title="Recent activity" />
        {l.recent_activity?.length ? (
          <ListCard>
            {l.recent_activity.slice(0, 8).map((a, i, arr) => (
              <ListItem key={`${a.at}-${i}`} icon="flash-outline" title={a.title} meta={a.subtitle} rightSub={when(a.at)} last={i === arr.length - 1} />
            ))}
          </ListCard>
        ) : <Card><Text style={s.muted}>No recent activity.</Text></Card>}

        <View style={{ gap: 10, marginTop: 24 }}>
          <Button label="Change assigned library" icon="swap-horizontal-outline" variant="secondary" onPress={() => setSheet('library')} />
          <Button label="Reset password" icon="key-outline" variant="outline" onPress={() => setSheet('password')} />
          <Button label={l.is_active ? 'Deactivate account' : 'Activate account'} icon={l.is_active ? 'pause-circle-outline' : 'play-circle-outline'}
            variant={l.is_active ? 'ghost' : 'success'} loading={update.isPending}
            onPress={() => confirmAction(l.is_active ? 'Deactivate account?' : 'Activate account?',
              l.is_active ? `${l.full_name} will be signed out and can't log in until reactivated.` : `${l.full_name} can log in again.`,
              l.is_active ? 'Deactivate' : 'Activate', () => update.mutate({ is_active: !l.is_active }, done(l.is_active ? 'Account deactivated' : 'Account activated')), l.is_active)} />
        </View>
      </Page>

      <Sheet visible={sheet === 'password'} onClose={() => setSheet(null)} title="Reset password"
        footer={<Button label="Set new password" loading={reset.isPending} onPress={() => pwd.length < 8 ? toast({ type: 'error', message: 'Use at least 8 characters' }) : reset.mutate(pwd, done('Password reset — share it with the librarian'))} />}>
        <Text style={s.sheetText}>The librarian is signed out everywhere and must use the new password.</Text>
        <Input label="New password" isPassword value={pwd} onChangeText={setPwd} placeholder="At least 8 characters" />
      </Sheet>
      <Sheet visible={sheet === 'library'} onClose={() => setSheet(null)} title="Assigned library">
        <Chips value={l.library_id ?? null} onChange={v => update.mutate({ library_id: v }, done('Library changed'))}
          options={(libs.data ?? []).map(x => ({ label: x.name, value: x.id }))} />
        <Text style={[s.sheetText, { marginTop: 14 }]}>The librarian only sees students, seats and money of the selected library.</Text>
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  name: { fontSize: 20, fontWeight: '800', color: UI.text, marginTop: 12 },
  meta: { fontSize: 13, color: UI.textMuted, marginTop: 4 },
  muted: { fontSize: 13, color: UI.textMuted, textAlign: 'center' },
  sheetText: { fontSize: 13, color: UI.textMuted, marginBottom: 14, lineHeight: 19 },
});

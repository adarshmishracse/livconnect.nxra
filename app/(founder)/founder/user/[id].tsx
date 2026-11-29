import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { UI } from '../../../../src/constants/colors';
import {
  Page, PageHeader, SectionCard, ListRow, Avatar, StatusPill, ActionButton, ConfirmSheet, QueryState, Note,
  ROLE_LABEL, fmtDate, fmtDateTime, relTime, titleCase, errorMessage,
} from '../../../../src/components/common';
import { useFounderUser, useSetUserActive, useDeleteUser, useResetUserPassword } from '../../../../src/hooks/useFounder';
import { useAuthStore } from '../../../../src/store/authStore';
import { useUIStore } from '../../../../src/store/uiStore';

type Sheet = null | 'deactivate' | 'activate' | 'delete' | 'reset';

export default function FounderUserDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const me = useAuthStore((s) => s.profile);
  const addToast = useUIStore((s) => s.addToast);
  const q = useFounderUser(id);
  const setActive = useSetUserActive();
  const del = useDeleteUser();
  const reset = useResetUserPassword();
  const [sheet, setSheet] = useState<Sheet>(null);
  const u = q.data;
  const isSelf = !!u && u.id === me?.id;

  const done = (msg: string) => { setSheet(null); addToast({ type: 'success', message: msg }); };
  const fail = (e: unknown) => addToast({ type: 'error', message: errorMessage(e) });

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Account" fallbackHref="/founder/users" />
      <Page refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
        <QueryState query={q}>
          {u && (
            <>
              <View style={styles.hero}>
                <Avatar name={u.full_name} url={u.avatar_url} size={78} />
                <Text style={styles.name}>{u.full_name}</Text>
                <Text style={styles.role}>{ROLE_LABEL[u.role] ?? u.role}{u.student_code ? ` · ${u.student_code}` : ''}</Text>
                <View style={{ marginTop: 8 }}><StatusPill status={u.deleted_at ? 'deleted' : u.is_active ? 'active' : 'inactive'} /></View>
              </View>

              <SectionCard title="Details" padded={false}>
                <ListRow icon="call-outline" title={u.phone ?? '—'} subtitle="Mobile (login ID)" />
                <ListRow icon="mail-outline" title={u.email ?? 'No email'} subtitle="Email" />
                <ListRow icon="briefcase-outline" title={u.organization_name ?? '—'} subtitle="Business" />
                <ListRow icon="calendar-outline" title={fmtDate(u.created_at, true)} subtitle="Joined" />
                <ListRow icon="time-outline" title={u.last_login_at ? fmtDateTime(u.last_login_at) : 'Never'} subtitle="Last login" last />
              </SectionCard>

              {!!u.libraries?.length && (
                <SectionCard title="Libraries" padded={false}>
                  {u.libraries.map((l, i, arr) => (
                    <ListRow key={l.id} icon="library-outline" tone="purple" title={l.name} subtitle={l.city ?? undefined}
                      status={l.status} last={i === arr.length - 1} />
                  ))}
                </SectionCard>
              )}

              {!!u.memberships?.length && (
                <SectionCard title="Memberships" padded={false}>
                  {u.memberships.map((m, i, arr) => (
                    <ListRow key={m.membership_no} icon="card-outline" tone="info" title={m.library_name}
                      subtitle={`${m.membership_no} · ${fmtDate(m.start_date)} – ${fmtDate(m.end_date, true)}`}
                      status={m.status} last={i === arr.length - 1} />
                  ))}
                </SectionCard>
              )}

              <SectionCard title="Founder controls">
                {isSelf ? (
                  <Note text="This is your own founder account. You can't deactivate or delete yourself." />
                ) : (
                  <View style={{ gap: 10 }}>
                    {u.is_active
                      ? <ActionButton label="Deactivate account" icon="pause-circle-outline" variant="secondary" onPress={() => setSheet('deactivate')} />
                      : <ActionButton label="Activate account" icon="play-circle-outline" onPress={() => setSheet('activate')} />}
                    <ActionButton label="Reset password" icon="key-outline" variant="secondary" onPress={() => setSheet('reset')} />
                    {!u.deleted_at && <ActionButton label="Delete account" icon="trash-outline" variant="danger" onPress={() => setSheet('delete')} />}
                  </View>
                )}
              </SectionCard>

              {!!u.sessions?.length && (
                <SectionCard title="Login activity" padded={false}>
                  {u.sessions.slice(0, 5).map((s, i, arr) => (
                    <ListRow key={s.id} icon={/web/i.test(s.device ?? '') ? 'desktop-outline' : 'phone-portrait-outline'}
                      title={s.device ?? 'Unknown device'} subtitle={`Signed in ${fmtDateTime(s.created_at)}`}
                      status={s.revoked_at ? 'closed' : 'active'} last={i === arr.length - 1} />
                  ))}
                </SectionCard>
              )}

              {!!u.recent_activity?.length && (
                <SectionCard title="Recent activity" padded={false}>
                  {u.recent_activity.slice(0, 10).map((a, i, arr) => (
                    <ListRow key={`${a.action}-${a.created_at}-${i}`} icon="pulse-outline" title={titleCase(a.action.replace(/\./g, ' '))}
                      subtitle={titleCase(a.resource_type)}
                      right={<Text style={styles.when}>{relTime(a.created_at)}</Text>} last={i === arr.length - 1} />
                  ))}
                </SectionCard>
              )}
            </>
          )}
        </QueryState>
      </Page>

      <ConfirmSheet
        visible={sheet === 'deactivate' || sheet === 'activate'}
        title={sheet === 'deactivate' ? 'Deactivate this account?' : 'Activate this account?'}
        message={sheet === 'deactivate' ? `${u?.full_name} will be signed out everywhere and can't log in until reactivated.` : `${u?.full_name} will be able to log in again.`}
        confirmLabel={sheet === 'deactivate' ? 'Deactivate' : 'Activate'} destructive={sheet === 'deactivate'} loading={setActive.isPending}
        onClose={() => setSheet(null)}
        onConfirm={() => u && setActive.mutate({ id: u.id, active: sheet === 'activate' }, {
          onSuccess: () => { done(sheet === 'activate' ? 'Account activated' : 'Account deactivated'); q.refetch(); }, onError: fail,
        })}
      />
      <ConfirmSheet
        visible={sheet === 'delete'} title="Delete this account?" destructive confirmLabel="Delete" loading={del.isPending}
        message="The account is closed and signed out. Payment and attendance history is kept for records."
        inputLabel={`Type ${u?.phone ?? 'DELETE'} to confirm`} inputRequired
        onClose={() => setSheet(null)}
        onConfirm={(text) => {
          if (!u) return;
          if (text !== (u.phone ?? 'DELETE')) return addToast({ type: 'error', message: 'Confirmation text does not match.' });
          del.mutate(u.id, { onSuccess: () => { done('Account deleted'); router.replace('/founder/users' as any); }, onError: fail });
        }}
      />
      <ConfirmSheet
        visible={sheet === 'reset'} title="Reset password" icon="key-outline" confirmLabel="Set password" loading={reset.isPending}
        message="Share the new password with the user privately. They can change it from Profile & Settings."
        inputLabel="New password (min 8 characters)" inputRequired secureInput
        onClose={() => setSheet(null)}
        onConfirm={(pw) => {
          if (!u) return;
          if (pw.length < 8) return addToast({ type: 'error', message: 'Use at least 8 characters.' });
          reset.mutate({ id: u.id, password: pw }, { onSuccess: () => done('Password reset'), onError: fail });
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', paddingVertical: 8 },
  name: { fontSize: 21, fontWeight: '800', color: UI.text, marginTop: 12 },
  role: { fontSize: 13.5, color: UI.textMuted, marginTop: 2 },
  when: { fontSize: 11.5, color: UI.textFaint },
});

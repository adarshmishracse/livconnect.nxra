import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { UI } from '../../../../src/constants/colors';
import { useAnnouncements } from '../../../../src/hooks/useOwner';
import { Button } from '../../../../src/components/ui/Button';
import { fmtDate } from '../../../../src/components/owner/kit';
import { Page, Card, SectionTitle, QueryState, Empty, StatusPill, labelFor } from '../../../../src/components/owner/ui';

const when = (ts?: string | null) => (ts ? new Date(ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

export default function AnnouncementsScreen() {
  const router = useRouter();
  const q = useAnnouncements();
  const now = Date.now();
  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <Button label="Create announcement" icon="megaphone-outline" onPress={() => router.push('/owner/announcement-form' as any)} />
      <SectionTitle title="Announcement history" />
      <QueryState query={q}>
        {q.data?.length ? (
          <View style={{ gap: 12 }}>
            {q.data.map(a => {
              const scheduled = a.starts_at && new Date(a.starts_at).getTime() > now;
              const expired = a.expires_at && new Date(a.expires_at).getTime() < now;
              const status = a.status ?? (scheduled ? 'scheduled' : expired ? 'expired' : 'delivered');
              return (
                <Card key={a.id}>
                  <View style={s.head}>
                    <Text style={s.title} numberOfLines={2}>{a.title}</Text>
                    <StatusPill status={status} />
                  </View>
                  <Text style={s.msg} numberOfLines={3}>{a.message}</Text>
                  <View style={s.metaRow}>
                    <Meta icon="people-outline" text={labelFor(a.audience)} />
                    <Meta icon="business-outline" text={a.library_names?.length ? a.library_names.join(', ') : a.library_ids?.length ? `${a.library_ids.length} libraries` : 'All libraries'} />
                    {a.student_profile_ids?.length ? <Meta icon="person-outline" text={`${a.student_profile_ids.length} selected students`} /> : null}
                  </View>
                  <View style={s.foot}>
                    <Text style={s.footText}>{scheduled ? `Starts ${when(a.starts_at)}` : `Sent ${when(a.starts_at ?? a.created_at)}`}{a.expires_at ? ` · until ${fmtDate(a.expires_at)}` : ''}</Text>
                    <Text style={s.footText}>{a.delivered ?? 0} delivered · {a.read ?? 0} read</Text>
                  </View>
                </Card>
              );
            })}
          </View>
        ) : <Empty icon="megaphone-outline" title="No announcements yet" text="Send a message to students and librarians of one or all libraries." />}
      </QueryState>
    </Page>
  );
}

function Meta({ icon, text }: { icon: any; text: string }) {
  return <View style={s.meta}><Ionicons name={icon} size={13} color={UI.textMuted} /><Text style={s.metaText} numberOfLines={1}>{text}</Text></View>;
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { flex: 1, fontSize: 15, fontWeight: '800', color: UI.text },
  msg: { fontSize: 13, color: UI.textBody, marginTop: 6, lineHeight: 19 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 12 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  metaText: { fontSize: 12, color: UI.textMuted, fontWeight: '600' },
  foot: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#EEF2F7', gap: 8 },
  footText: { fontSize: 11, color: UI.textFaint, fontWeight: '600' },
});

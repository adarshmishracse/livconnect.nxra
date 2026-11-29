import React from 'react';
import { View, Text, StyleSheet, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { Page, SectionCard, ListCard, ListRow, QueryState, StatusPill, SectionTitle, fmtTime, titleCase } from '../../../../src/components/common';
import { UI } from '../../../../src/constants/colors';
import { useLogout } from '../../../../src/hooks/useAuth';
import { useLibraryInfo } from '../../../../src/hooks/useLibrarian';
import { InfoLine, LibrarySwitcher, shortDay, toDays } from '../../../../src/components/librarian/kit';

/** L16: account settings, assigned library information and help. */
export default function LibrarianSettings() {
  const router = useRouter();
  const logout = useLogout();
  const q = useLibraryInfo();
  const d = q.data;
  const lib = d?.library;
  const policy = d?.attendance_policy;
  const rules = d?.seat_allocation_rules ?? {};
  const ruleRows = (['membership', 'renewal', 'cancellation', 'payment_adjustment'] as const).filter((k) => rules[k]);
  const go = (href: string) => router.push(href as any);

  return (
    <Page refreshing={q.isRefetching} onRefresh={q.refetch}>
      <LibrarySwitcher />
      <SectionTitle title="Account" />
      <ListCard>
        <ListRow icon="person-circle-outline" title="Edit profile" subtitle="Photo, name and contact" onPress={() => go('/librarian/profile')} />
        <ListRow icon="key-outline" tone="warning" title="Change password" subtitle="Keep your account secure" onPress={() => go('/librarian/profile')} />
        <ListRow icon="phone-portrait-outline" tone="purple" title="Login sessions" subtitle="Devices signed in to your account" onPress={() => go('/librarian/profile')} />
        <ListRow icon="notifications-outline" tone="success" title="Notification preferences" onPress={() => go('/librarian/profile')} last />
      </ListCard>

      <QueryState query={q} skeletonRows={4}>
        {lib && (
          <>
            <SectionCard title="Assigned library">
              <Text style={styles.libName}>{lib.name}</Text>
              <Text style={styles.libAddr}>{[lib.address, lib.city, lib.state].filter(Boolean).join(', ')}</Text>
              <View style={{ height: 8 }} />
              <InfoLine label="Library ID" value={lib.library_code} />
              <InfoLine label="Opening hours" value={lib.opens_at ? `${fmtTime(lib.opens_at)} – ${fmtTime(lib.closes_at)}` : null} />
              <InfoLine label="Working days" value={toDays(lib.working_days).map(shortDay).join(', ') || null} />
              <InfoLine label="Contact" value={lib.contact_phone} />
              <InfoLine label="Status" value={<StatusPill status={lib.status} label={titleCase(lib.status)} />} last={!(lib.facilities ?? []).length} />
              {(lib.facilities ?? []).length > 0 && <InfoLine label="Facilities" value={lib.facilities.join(', ')} last />}
            </SectionCard>

            <SectionCard title="Shift timings" padded={false}>
              {(d.shifts ?? []).map((s: any, i: number, arr: any[]) => (
                <ListRow key={s.id} icon="time-outline" title={s.name} subtitle={`${fmtTime(s.start_time)} – ${fmtTime(s.end_time)}`}
                  meta={toDays(s.working_days).map(shortDay).join(' ')} status={s.booking_open ? null : 'closed'} last={i === arr.length - 1}
                  onPress={() => go(`/librarian/shift/${s.id}`)} />
              ))}
            </SectionCard>

            {policy && (
              <SectionCard title="Attendance policy">
                <InfoLine label="GPS verification" value={policy.gps_verification ? 'Required' : 'Off'} />
                <InfoLine label="Allowed distance" value={`${policy.radius_m} m from the library`} />
                <InfoLine label="Check-in window" value={`${policy.checkin_window_minutes} min before shift start until it ends`} />
                <InfoLine label="Manual attendance" value={policy.manual_attendance_allowed ? 'Allowed (with reason)' : 'Not allowed'} last />
              </SectionCard>
            )}

            <SectionCard title="Seat allocation & membership rules">
              {ruleRows.length ? ruleRows.map((k, i) => (
                <View key={k} style={[styles.rule, i > 0 && styles.ruleBorder]}>
                  <Text style={styles.ruleTitle}>{titleCase(k)}</Text>
                  <Text style={styles.ruleText}>{rules[k]}</Text>
                </View>
              )) : (
                <Text style={styles.ruleText}>Seats are allocated per shift: one seat can be given to different students in non-overlapping shifts. The agreed fee is saved when a booking is approved.</Text>
              )}
              {!!lib.rules && <Text style={[styles.ruleText, { marginTop: 10 }]}>{lib.rules}</Text>}
            </SectionCard>
          </>
        )}
      </QueryState>

      <SectionTitle title="Help" style={{ marginTop: 22 }} />
      <ListCard>
        <ListRow icon="sparkles-outline" title="Ask LivConnect" subtitle="Step-by-step answers" onPress={() => go('/librarian/help')} />
        <ListRow icon="help-buoy-outline" tone="info" title="FAQs & support requests" subtitle="Report a technical issue, see your requests" onPress={() => go('/librarian/support')} />
        <ListRow icon="call-outline" tone="success" title="Contact owner"
          subtitle={d?.owner_contact ? `${d.owner_contact.full_name} · ${d.owner_contact.phone}` : 'Send a message from support'}
          onPress={() => d?.owner_contact?.phone ? Linking.openURL(`tel:${d.owner_contact.phone}`) : go('/librarian/support')} last />
      </ListCard>

      <ListCard style={{ marginTop: 16 }}>
        <ListRow icon="log-out-outline" title="Log out" danger onPress={() => logout.mutate()} last />
      </ListCard>
    </Page>
  );
}

const styles = StyleSheet.create({
  libName: { fontSize: 17, fontWeight: '800', color: UI.text },
  libAddr: { fontSize: 13, color: UI.textMuted, marginTop: 3 },
  rule: { paddingVertical: 10 },
  ruleBorder: { borderTopWidth: 1, borderTopColor: '#EEF2F7' },
  ruleTitle: { fontSize: 13.5, fontWeight: '800', color: UI.text, marginBottom: 4 },
  ruleText: { fontSize: 13.5, color: UI.textBody, lineHeight: 20 },
});

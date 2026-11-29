import React from 'react';
import { View, Text, StyleSheet, Image, ScrollView, TouchableOpacity, Linking } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../../../src/constants/colors';
import { useComplaint } from '../../../../src/hooks/useStudent';
import { categoryIcon, categoryLabel } from '../../../../src/components/student/complaintMeta';
import {
  StudentScreen, WhiteCard, SectionTitle, StatusPill, InfoLine, LoadingBlock, ErrorBlock, fmtDateTime, titleCase,
} from '../../../../src/components/student/ui';

const STEPS = ['open', 'in_progress', 'resolved'];

export default function ComplaintDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: c, isLoading, isError, refetch, isRefetching } = useComplaint(id);

  if (isLoading) return <StudentScreen title="Complaint"><LoadingBlock /></StudentScreen>;
  if (isError || !c) return <StudentScreen title="Complaint"><ErrorBlock onRetry={refetch} /></StudentScreen>;

  const stepIndex = c.status === 'escalated' ? 1 : Math.max(0, STEPS.indexOf(c.status));

  return (
    <StudentScreen title={c.ticket_no ?? 'Complaint'} refreshing={isRefetching} onRefresh={refetch}>
      <WhiteCard>
        <View style={s.head}>
          <View style={s.icon}><Ionicons name={categoryIcon(c.category)} size={20} color={Product.blue} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.cat}>{categoryLabel(c.category)}</Text>
            <Text style={s.title}>{c.title ?? 'Complaint'}</Text>
          </View>
          <StatusPill status={c.status} />
        </View>
        <Text style={s.desc}>{c.description}</Text>
        {(c.photos ?? []).length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
            {(c.photos ?? []).map((p) => (
              <TouchableOpacity key={p} onPress={() => Linking.openURL(p)}><Image source={{ uri: p }} style={s.photo} /></TouchableOpacity>
            ))}
          </ScrollView>
        )}
        <View style={{ marginTop: 10 }}>
          <InfoLine label="Submitted" value={fmtDateTime(c.created_at)} />
          <InfoLine label="Priority" value={titleCase(c.priority ?? 'medium')} last />
        </View>
      </WhiteCard>

      <SectionTitle title="Progress" />
      <WhiteCard>
        <View style={s.track}>
          {STEPS.map((st, i) => (
            <React.Fragment key={st}>
              <View style={s.stepCol}>
                <View style={[s.stepDot, i <= stepIndex && s.stepDotOn]}>
                  {i <= stepIndex ? <Ionicons name="checkmark" size={13} color="#fff" /> : null}
                </View>
                <Text style={[s.stepLabel, i <= stepIndex && { color: Product.blue }]}>{titleCase(st)}</Text>
              </View>
              {i < STEPS.length - 1 && <View style={[s.stepLine, i < stepIndex && s.stepLineOn]} />}
            </React.Fragment>
          ))}
        </View>
        {c.status === 'escalated' && <Text style={s.escalated}>Escalated to the library owner.</Text>}
      </WhiteCard>

      <SectionTitle title="Librarian responses" />
      {(c.responses ?? []).length === 0 ? (
        <WhiteCard><Text style={s.none}>No response yet. You'll be notified when the librarian replies.</Text></WhiteCard>
      ) : (c.responses ?? []).map((r) => (
        <View key={r.id} style={s.bubble}>
          <View style={s.bubbleHead}>
            <Text style={s.author}>{r.author_name ?? titleCase(r.author_role ?? 'librarian')}</Text>
            <Text style={s.time}>{fmtDateTime(r.created_at)}</Text>
          </View>
          <Text style={s.msg}>{r.message}</Text>
        </View>
      ))}

      {c.status === 'resolved' && (
        <>
          <SectionTitle title="Resolution" />
          <WhiteCard style={{ backgroundColor: Tone.success.bg }}>
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <Ionicons name="checkmark-circle" size={22} color={Tone.success.fg} />
              <Text style={[s.msg, { color: Tone.success.fg, flex: 1, fontWeight: '700' }]}>This complaint has been resolved.</Text>
            </View>
            {c.resolution_proof_url ? (
              <TouchableOpacity onPress={() => Linking.openURL(c.resolution_proof_url!)}>
                <Image source={{ uri: c.resolution_proof_url }} style={[s.photo, { marginTop: 12, width: '100%', height: 170 }]} />
              </TouchableOpacity>
            ) : null}
          </WhiteCard>
        </>
      )}
    </StudentScreen>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 42, height: 42, borderRadius: 12, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  cat: { fontSize: 12, fontWeight: '700', color: UI.textMuted },
  title: { fontSize: 16, fontWeight: '800', color: UI.text, marginTop: 2 },
  desc: { fontSize: 14, color: UI.textBody, lineHeight: 21, marginTop: 12 },
  photo: { width: 110, height: 110, borderRadius: 12, marginRight: 10, backgroundColor: UI.tint },
  track: { flexDirection: 'row', alignItems: 'flex-start' },
  stepCol: { alignItems: 'center', width: 76 },
  stepDot: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#E2E8F0', justifyContent: 'center', alignItems: 'center' },
  stepDotOn: { backgroundColor: Product.blueBright },
  stepLabel: { fontSize: 11.5, fontWeight: '700', color: UI.textFaint, marginTop: 6 },
  stepLine: { flex: 1, height: 3, borderRadius: 2, backgroundColor: '#E2E8F0', marginTop: 11 },
  stepLineOn: { backgroundColor: Product.blueBright },
  escalated: { fontSize: 12.5, color: Tone.purple.fg, fontWeight: '700', marginTop: 12, textAlign: 'center' },
  none: { fontSize: 13, color: UI.textMuted, textAlign: 'center', lineHeight: 19 },
  bubble: { backgroundColor: '#fff', borderRadius: 16, borderTopLeftRadius: 4, padding: 14, marginBottom: 10, borderLeftWidth: 3, borderLeftColor: Product.blueBright },
  bubbleHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  author: { fontSize: 13, fontWeight: '800', color: UI.text },
  time: { fontSize: 11.5, color: UI.textFaint },
  msg: { fontSize: 14, color: UI.textBody, lineHeight: 20 },
});

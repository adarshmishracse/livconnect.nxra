import React, { useState } from 'react';
import { View, Text, Image, ScrollView, StyleSheet, Pressable, Linking } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Page, PageHeader, SectionCard, StatusPill, FilterChips, Field, ActionButton, ConfirmSheet, FileUploadButton, QueryState, Avatar,
  fmtDateTime, fmtDate, titleCase, errorMessage,
} from '../../../../src/components/common';
import { Product, UI, CardShadow } from '../../../../src/constants/colors';
import { fileUrl } from '../../../../src/lib/api';
import { useUIStore } from '../../../../src/store/uiStore';
import { librarianService as svc } from '../../../../src/services/librarian.service';
import { useDetail, useLibMutation } from '../../../../src/hooks/useLibrarian';
import { InfoLine, label } from '../../../../src/components/librarian/kit';

const PRIORITIES = [{ label: 'Low', value: 'low' }, { label: 'Medium', value: 'medium' }, { label: 'High', value: 'high' }, { label: 'Urgent', value: 'urgent' }];

export default function ComplaintDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useUIStore((s) => s.addToast);
  const q = useDetail('complaint', id, svc.complaint);
  const c = q.data;
  const [message, setMessage] = useState('');
  const [proof, setProof] = useState('');
  const [escalate, setEscalate] = useState(false);
  const fail = (e: unknown) => toast({ type: 'error', message: errorMessage(e) });

  const update = useLibMutation((body: { priority?: string; status?: string }) => svc.updateComplaint(id!, body));
  const respond = useLibMutation(() => svc.respondComplaint(id!, { message: message.trim(), resolution_proof_url: proof || undefined }));
  const doEscalate = useLibMutation((note: string) => svc.escalateComplaint(id!, note));

  const photos: string[] = [...(c?.photos ?? []), ...(c?.photo_url ? [c.photo_url] : [])].filter(Boolean);
  const resolved = c?.status === 'resolved';

  return (
    <Page header={<PageHeader title={c?.ticket_no ?? 'Complaint'} fallbackHref="/librarian/complaints" />} refreshing={q.isRefetching} onRefresh={q.refetch}>
      <QueryState query={q}>
        {c && (
          <>
            <View style={styles.hero}>
              <View style={styles.heroTop}>
                <StatusPill status={c.status} label={label(c.status)} />
                <StatusPill status={c.priority} label={`${titleCase(c.priority)} priority`} />
              </View>
              <Text style={styles.title}>{c.title ?? titleCase(c.category)}</Text>
              <Text style={styles.meta}>{titleCase(c.category)} · {fmtDateTime(c.date)}</Text>
              {!!c.description && <Text style={styles.desc}>{c.description}</Text>}
              {photos.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, marginTop: 14 }}>
                  {photos.map((p) => (
                    <Pressable key={p} onPress={() => Linking.openURL(fileUrl(p)!)}>
                      <Image source={{ uri: fileUrl(p) }} style={styles.photo} />
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>

            <SectionCard title="Student">
              <View style={styles.student}>
                <Avatar name={c.student_name} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.sName}>{c.student_name}</Text>
                  <Text style={styles.sSub}>{c.student_id}</Text>
                </View>
                <Pressable onPress={() => Linking.openURL(`tel:${c.student_mobile}`)} style={styles.call}><Ionicons name="call-outline" size={18} color={Product.blue} /></Pressable>
              </View>
            </SectionCard>

            {!resolved && (
              <SectionCard title="Priority">
                <FilterChips options={PRIORITIES} value={c.priority} onChange={(p) => update.mutate({ priority: p }, { onSuccess: () => toast({ type: 'success', message: 'Priority updated' }), onError: fail })} />
              </SectionCard>
            )}

            <SectionCard title={`Responses (${c.responses?.length ?? 0})`}>
              {(c.responses ?? []).length ? c.responses.map((r: any) => (
                <View key={r.id} style={[styles.bubble, r.author_role === 'librarian' || r.author_role === 'owner' ? styles.bubbleStaff : styles.bubbleStudent]}>
                  <Text style={styles.bAuthor}>{r.author_name ?? titleCase(r.author_role)} · {titleCase(r.author_role)}</Text>
                  <Text style={styles.bText}>{r.message}</Text>
                  <Text style={styles.bTime}>{fmtDateTime(r.created_at)}</Text>
                </View>
              )) : <Text style={styles.none}>No responses yet.</Text>}
              {!!c.resolution_proof_url && (
                <Pressable onPress={() => Linking.openURL(fileUrl(c.resolution_proof_url)!)} style={styles.proof}>
                  <Ionicons name="image-outline" size={16} color={Product.blue} /><Text style={styles.proofText}>View resolution proof</Text>
                </Pressable>
              )}
              {!resolved && (
                <View style={{ marginTop: 14 }}>
                  <Field label="Add a response" multiline placeholder="Tell the student what you are doing" value={message} onChangeText={setMessage} />
                  <FileUploadButton value={proof} label="Attach resolution proof (optional)" onUploaded={setProof} onRemove={() => setProof('')} />
                  <ActionButton label="Send response" icon="send-outline" style={{ marginTop: 12 }} disabled={!message.trim()} loading={respond.isPending}
                    onPress={() => respond.mutate(undefined, { onSuccess: () => { setMessage(''); setProof(''); toast({ type: 'success', message: 'Response sent to the student' }); }, onError: fail })} />
                </View>
              )}
            </SectionCard>

            <SectionCard title="Timeline">
              <InfoLine label="Submitted" value={fmtDate(c.date, true)} />
              <InfoLine label="Last update" value={fmtDateTime(c.updated_at)} />
              <InfoLine label="Escalated" value={c.escalated_at ? fmtDateTime(c.escalated_at) : 'No'} last />
            </SectionCard>

            {!resolved && (
              <View style={styles.actions}>
                {c.status === 'open' && (
                  <ActionButton label="Start work" icon="construct-outline" variant="secondary" style={styles.half} loading={update.isPending}
                    onPress={() => update.mutate({ status: 'in_progress' }, { onSuccess: () => toast({ type: 'success', message: 'Marked as in progress' }), onError: fail })} />
                )}
                <ActionButton label="Resolve" icon="checkmark-done-outline" style={styles.half} loading={update.isPending}
                  onPress={() => update.mutate({ status: 'resolved' }, { onSuccess: () => toast({ type: 'success', message: 'Complaint resolved — student notified' }), onError: fail })} />
                {c.status !== 'escalated' && (
                  <ActionButton label="Escalate to owner" icon="arrow-up-circle-outline" variant="danger" style={styles.full} onPress={() => setEscalate(true)} />
                )}
              </View>
            )}
            {resolved && (
              <ActionButton label="Reopen" icon="refresh-outline" variant="secondary" style={{ marginTop: 22 }}
                onPress={() => update.mutate({ status: 'open' }, { onSuccess: () => toast({ type: 'success', message: 'Complaint reopened' }), onError: fail })} />
            )}
          </>
        )}
      </QueryState>

      <ConfirmSheet visible={escalate} title="Escalate to the owner?" message="The owner is notified and can follow up."
        confirmLabel="Escalate" destructive icon="arrow-up-circle-outline" inputLabel="Note for the owner (optional)" loading={doEscalate.isPending}
        onConfirm={(note) => doEscalate.mutate(note, { onSuccess: () => { toast({ type: 'success', message: 'Escalated to owner' }); setEscalate(false); }, onError: fail })}
        onClose={() => setEscalate(false)} />
    </Page>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: '#fff', borderRadius: 22, padding: 18, ...CardShadow },
  heroTop: { flexDirection: 'row', gap: 8 },
  title: { fontSize: 19, fontWeight: '800', color: UI.text, marginTop: 12 },
  meta: { fontSize: 12.5, color: UI.textMuted, marginTop: 3 },
  desc: { fontSize: 14.5, color: UI.textBody, marginTop: 12, lineHeight: 21 },
  photo: { width: 110, height: 110, borderRadius: 14, backgroundColor: '#EEF2F7' },
  student: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sName: { fontSize: 15, fontWeight: '700', color: UI.text },
  sSub: { fontSize: 12.5, color: UI.textMuted, marginTop: 2 },
  call: { width: 40, height: 40, borderRadius: 20, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  bubble: { borderRadius: 16, padding: 12, marginBottom: 10, maxWidth: '92%' },
  bubbleStaff: { backgroundColor: UI.tint, alignSelf: 'flex-end' },
  bubbleStudent: { backgroundColor: '#F1F5F9', alignSelf: 'flex-start' },
  bAuthor: { fontSize: 11.5, fontWeight: '800', color: UI.textMuted },
  bText: { fontSize: 14, color: UI.text, marginTop: 3, lineHeight: 20 },
  bTime: { fontSize: 10.5, color: UI.textFaint, marginTop: 4 },
  none: { fontSize: 13, color: UI.textMuted },
  proof: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  proofText: { fontSize: 13, fontWeight: '700', color: Product.blue },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 22 },
  half: { flexGrow: 1, flexBasis: '45%' },
  full: { flexBasis: '100%' },
});

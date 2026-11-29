import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, ActivityIndicator, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, CardShadow } from '../../constants/colors';
import { useAsk, useCreateSupport, useHelpTopicsList, useMySupport } from '../../hooks/useSupport';
import { SUPPORT_URL, type HelpAnswer, type SupportType } from '../../services/support.service';
import { useUIStore } from '../../store/uiStore';
import { Page, SectionCard, ListRow, Field, ActionButton, Segmented, StatusPill, Note, FilterChips, EmptyState, QueryState, Tap } from './primitives';
import { errorMessage, fmtDate } from './format';

type Tab = 'help' | 'request' | 'history';

/**
 * Help & Support body: local "Ask LivConnect" assistant + FAQ topics (no cloud AI), submit a
 * technical issue / feedback / message, request history, and the NXRA contact link.
 * `contactType` adds a "contact owner"/"contact librarian" option for that panel.
 */
export function SupportCenter({ contactType, showAssistant = true }: {
  contactType?: Extract<SupportType, 'contact_owner' | 'contact_librarian'>; showAssistant?: boolean;
}) {
  const [tab, setTab] = useState<Tab>(showAssistant ? 'help' : 'request');
  return (
    <Page>
      <Segmented
        options={[
          ...(showAssistant ? [{ label: 'Ask & FAQ', value: 'help' as Tab }] : []),
          { label: 'New request', value: 'request' as Tab }, { label: 'My requests', value: 'history' as Tab },
        ]}
        value={tab} onChange={setTab}
      />
      {tab === 'help' && <HelpTab />}
      {tab === 'request' && <RequestTab contactType={contactType} onSent={() => setTab('history')} />}
      {tab === 'history' && <HistoryTab />}
      <Tap onPress={() => Linking.openURL(SUPPORT_URL)} style={styles.contact}>
        <View style={styles.contactIcon}><Ionicons name="headset-outline" size={20} color={Product.blue} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.contactTitle}>Contact NXRA support</Text>
          <Text style={styles.contactSub}>nxra.in/contact</Text>
        </View>
        <Ionicons name="open-outline" size={18} color={UI.textFaint} />
      </Tap>
    </Page>
  );
}

/** Just the local assistant (question box + answer steps + topics). */
export function HelpAssistantPanel() {
  return <HelpTab />;
}

function HelpTab() {
  const topics = useHelpTopicsList();
  const ask = useAsk();
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState('');
  const [result, setResult] = useState<HelpAnswer | null>(null);

  const submit = (q: string) => {
    const text = q.trim();
    if (!text) return;
    setQuestion(text); setAsked(text);
    ask.mutate(text, { onSuccess: setResult, onError: () => setResult(null) });
  };

  return (
    <View style={{ marginTop: 16 }}>
      <View style={styles.askBox}>
        <Ionicons name="sparkles" size={18} color={Product.blueBright} />
        <TextInput
          value={question} onChangeText={setQuestion} onSubmitEditing={() => submit(question)}
          placeholder="Ask how to do something…" placeholderTextColor={UI.textFaint} returnKeyType="search" style={styles.askInput}
        />
        <Pressable onPress={() => submit(question)} style={styles.send} disabled={ask.isPending} accessibilityLabel="Ask">
          {ask.isPending ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="arrow-up" size={18} color="#fff" />}
        </Pressable>
      </View>
      <Text style={styles.local}>Answers come from LivConnect's built-in guide on your server — nothing is sent to the internet.</Text>

      {ask.isError && <View style={{ marginTop: 12 }}><Note tone="error" icon="alert-circle-outline" text={errorMessage(ask.error)} /></View>}

      {result && (result.answer ? (
        <View style={{ marginTop: 18 }}>
          <Text style={styles.askedLabel}>You asked</Text>
          <Text style={styles.asked}>{asked}</Text>
          <Text style={styles.answerTitle}>{result.answer.title}</Text>
          {result.answer.steps.map((s, i) => (
            <View key={i} style={styles.step}>
              <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>
              <Text style={styles.stepText}>{s.replace(/\*\*/g, '')}</Text>
            </View>
          ))}
        </View>
      ) : (
        <View style={{ marginTop: 16 }}><Note text="No guide matched that. Try other words, pick a topic below, or send a support request." /></View>
      ))}

      <SectionCard title={result?.related?.length ? 'Related' : 'Frequently asked'} padded={false}>
        <QueryState query={topics} skeletonRows={4}>
          {(result?.related?.length ? result.related : (topics.data ?? []).slice(0, 12)).map((t, i, arr) => (
            <ListRow key={t.id} icon="help-circle-outline" title={t.title} onPress={() => submit(t.title)} last={i === arr.length - 1} />
          ))}
        </QueryState>
      </SectionCard>
    </View>
  );
}

const TYPES: { label: string; value: SupportType }[] = [
  { label: 'Technical issue', value: 'technical' },
  { label: 'Feedback', value: 'feedback' },
];

function RequestTab({ contactType, onSent }: { contactType?: SupportType; onSent: () => void }) {
  const create = useCreateSupport();
  const addToast = useUIStore((s) => s.addToast);
  const options = contactType
    ? [...TYPES, { label: contactType === 'contact_owner' ? 'Contact owner' : 'Contact librarian', value: contactType }]
    : TYPES;
  const [type, setType] = useState<SupportType>('technical');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const send = () => {
    if (subject.trim().length < 3 || message.trim().length < 5) {
      return addToast({ type: 'error', message: 'Add a short subject and describe the issue.' });
    }
    create.mutate({ type, subject: subject.trim(), message: message.trim() }, {
      onSuccess: () => { setSubject(''); setMessage(''); addToast({ type: 'success', message: 'Request sent' }); onSent(); },
      onError: (e) => addToast({ type: 'error', message: errorMessage(e) }),
    });
  };

  return (
    <SectionCard title="Send a request">
      <Text style={styles.label}>Type</Text>
      <FilterChips options={options} value={type} onChange={setType} style={{ marginBottom: 14 }} />
      <Field label="Subject" icon="create-outline" value={subject} onChangeText={setSubject} placeholder="Short summary" required />
      <Field label="Details" value={message} onChangeText={setMessage} placeholder="What happened? Steps help us fix it faster." multiline required />
      <ActionButton label="Send request" icon="send" onPress={send} loading={create.isPending} />
    </SectionCard>
  );
}

function HistoryTab() {
  const q = useMySupport();
  return (
    <View style={{ marginTop: 16 }}>
      <QueryState query={q}>
        {(q.data ?? []).length === 0 ? (
          <EmptyState icon="chatbubbles-outline" title="No requests yet" message="Requests you send appear here with their replies." />
        ) : (q.data ?? []).map((r) => (
          <View key={r.id} style={styles.ticket}>
            <View style={styles.ticketHead}>
              <Text style={styles.ticketNo}>{r.ticket_no ?? 'Request'} · {fmtDate(r.created_at, true)}</Text>
              <StatusPill status={r.status} />
            </View>
            <Text style={styles.ticketSubject}>{r.subject}</Text>
            <Text style={styles.ticketMsg} numberOfLines={3}>{r.message}</Text>
            {!!r.response && (
              <View style={styles.reply}>
                <Ionicons name="return-down-forward" size={14} color={Product.blue} />
                <Text style={styles.replyText}>{r.response}</Text>
              </View>
            )}
          </View>
        ))}
      </QueryState>
    </View>
  );
}

const styles = StyleSheet.create({
  askBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16, paddingLeft: 14, paddingRight: 6, height: 56, ...CardShadow },
  askInput: { flex: 1, fontSize: 15, color: UI.text, height: '100%', outlineStyle: 'none' } as any,
  send: { width: 44, height: 44, borderRadius: 12, backgroundColor: Product.blueBright, justifyContent: 'center', alignItems: 'center' },
  local: { fontSize: 11.5, color: UI.textFaint, marginTop: 8, marginLeft: 4 },
  askedLabel: { fontSize: 11, fontWeight: '700', color: UI.textFaint, textTransform: 'uppercase', letterSpacing: 0.5 },
  asked: { fontSize: 14, color: UI.textBody, marginTop: 2 },
  answerTitle: { fontSize: 18, fontWeight: '800', color: UI.text, marginTop: 14, marginBottom: 12 },
  step: { flexDirection: 'row', gap: 12, backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 10, ...CardShadow },
  stepNum: { width: 26, height: 26, borderRadius: 13, backgroundColor: Product.blueBright, justifyContent: 'center', alignItems: 'center' },
  stepNumText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  stepText: { flex: 1, fontSize: 14, color: UI.text, lineHeight: 21 },
  label: { fontSize: 13, fontWeight: '600', color: UI.textBody, marginBottom: 8 },
  ticket: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 10, ...CardShadow },
  ticketHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ticketNo: { fontSize: 12, color: UI.textMuted, fontWeight: '600' },
  ticketSubject: { fontSize: 15, fontWeight: '800', color: UI.text, marginTop: 8 },
  ticketMsg: { fontSize: 13, color: UI.textMuted, marginTop: 3, lineHeight: 18 },
  reply: { flexDirection: 'row', gap: 8, backgroundColor: UI.tint, borderRadius: 10, padding: 10, marginTop: 10 },
  replyText: { flex: 1, fontSize: 13, color: UI.textBody, lineHeight: 18 },
  contact: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff', borderRadius: 16, padding: 14, marginTop: 22, ...CardShadow },
  contactIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: UI.tint, justifyContent: 'center', alignItems: 'center' },
  contactTitle: { fontSize: 15, fontWeight: '800', color: UI.text },
  contactSub: { fontSize: 12, color: UI.textMuted, marginTop: 1 },
});

import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, Pressable, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '../layout/Header';
import { Product, UI, CardShadow } from '../../constants/colors';
import { useAskHelp, useHelpTopics } from '../../hooks/useHelp';
import type { HelpAnswer } from '../../types/manager.types';
import { Note, errorMessage } from '../owner/kit';

/** Local how-to assistant: answers come from the app's own knowledge base on the backend — no cloud AI. */
export function HelpAssistant() {
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<HelpAnswer | null>(null);
  const [asked, setAsked] = useState('');
  const topics = useHelpTopics();
  const ask = useAskHelp();

  const submit = (q: string) => {
    const text = q.trim();
    if (!text) return;
    setQuestion(text);
    setAsked(text);
    ask.mutate(text, { onSuccess: setResult, onError: () => setResult(null) });
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Ask LibConnect" showBack />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.inputBox}>
          <Ionicons name="sparkles" size={18} color={Product.blueBright} />
          <TextInput
            value={question}
            onChangeText={setQuestion}
            onSubmitEditing={() => submit(question)}
            placeholder="Type your question…"
            placeholderTextColor={UI.textFaint}
            returnKeyType="search"
            style={styles.input}
          />
          <Pressable onPress={() => submit(question)} style={styles.send} disabled={ask.isPending}>
            {ask.isPending ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name="arrow-up" size={18} color="#fff" />}
          </Pressable>
        </View>

        {ask.isError && <Note icon="alert-circle-outline" text={errorMessage(ask.error)} />}

        {result && (
          result.answer ? (
            <View style={{ marginTop: 20 }}>
              <Text style={styles.askedLabel}>You asked</Text>
              <Text style={styles.asked}>{asked}</Text>
              <Text style={styles.answerTitle}>{result.answer.title}</Text>
              {result.answer.steps.map((step, i) => (
                <View key={i} style={styles.step}>
                  <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={{ marginTop: 20 }}>
              <Note text="I couldn't find a guide for that. Try different words, or pick a topic below." />
            </View>
          )
        )}

        {!!result?.related?.length && (
          <TopicList title="Related" items={result.related} onPick={submit} />
        )}

        {!result && (
          <TopicList title="Popular questions" items={(topics.data ?? []).slice(0, 12)} onPick={submit} loading={topics.isLoading} />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function TopicList({ title, items, onPick, loading }: {
  title: string; items: { id: string; title: string }[]; onPick: (q: string) => void; loading?: boolean;
}) {
  return (
    <View style={{ marginTop: 24 }}>
      <Text style={styles.listTitle}>{title}</Text>
      {loading && <ActivityIndicator color={Product.blueBright} style={{ marginTop: 12 }} />}
      <View style={styles.list}>
        {items.map((t, i) => (
          <Pressable key={t.id} onPress={() => onPick(t.title)}
            style={({ pressed }) => [styles.topic, i < items.length - 1 && styles.topicBorder, pressed && { backgroundColor: '#F6F8FD' }]}>
            <Ionicons name="help-circle-outline" size={18} color={Product.blue} />
            <Text style={styles.topicText}>{t.title}</Text>
            <Ionicons name="chevron-forward" size={16} color={UI.textFaint} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Product.bg },
  body: { padding: 20, paddingBottom: 40 },
  inputBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 16,
    paddingLeft: 14, paddingRight: 6, height: 54, ...CardShadow,
  },
  input: { flex: 1, fontSize: 15, color: UI.text, height: '100%', outlineStyle: 'none' } as any,
  send: { width: 42, height: 42, borderRadius: 12, backgroundColor: Product.blueBright, justifyContent: 'center', alignItems: 'center' },
  askedLabel: { fontSize: 11, fontWeight: '700', color: UI.textFaint, textTransform: 'uppercase', letterSpacing: 0.5 },
  asked: { fontSize: 14, color: UI.textBody, marginTop: 2 },
  answerTitle: { fontSize: 18, fontWeight: '800', color: UI.text, marginTop: 16, marginBottom: 12 },
  step: { flexDirection: 'row', gap: 12, backgroundColor: '#fff', borderRadius: 14, padding: 14, marginBottom: 10, ...CardShadow },
  stepNum: { width: 26, height: 26, borderRadius: 13, backgroundColor: Product.blueBright, justifyContent: 'center', alignItems: 'center' },
  stepNumText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  stepText: { flex: 1, fontSize: 14, color: UI.text, lineHeight: 21 },
  listTitle: { fontSize: 15, fontWeight: '800', color: UI.text, marginBottom: 10 },
  list: { backgroundColor: '#fff', borderRadius: 16, overflow: 'hidden', ...CardShadow },
  topic: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 14 },
  topicBorder: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  topicText: { flex: 1, fontSize: 14, color: UI.text },
});

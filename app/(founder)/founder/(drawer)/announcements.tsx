import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { UI, CardShadow } from '../../../../src/constants/colors';
import {
  Page, SectionCard, Field, FilterChips, ActionButton, EmptyState, StatusPill, QueryState, Note, ConfirmSheet,
  fmtDateTime, titleCase, errorMessage,
} from '../../../../src/components/common';
import { useFounderAnnouncements, useFounderAnnounce } from '../../../../src/hooks/useFounder';
import { useUIStore } from '../../../../src/store/uiStore';

type Audience = 'everyone' | 'owners' | 'librarians' | 'students';

export default function FounderAnnouncements() {
  const history = useFounderAnnouncements();
  const send = useFounderAnnounce();
  const addToast = useUIStore((s) => s.addToast);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<Audience>('everyone');
  const [confirm, setConfirm] = useState(false);

  const submit = () => {
    if (title.trim().length < 3 || message.trim().length < 5) {
      return addToast({ type: 'error', message: 'Add a title and a message.' });
    }
    setConfirm(true);
  };

  return (
    <Page refreshing={history.isRefetching} onRefresh={() => history.refetch()}>
      <SectionCard title="New platform announcement" style={{ marginTop: 0 }}>
        <Text style={styles.label}>Send to</Text>
        <FilterChips
          options={[{ label: 'Everyone', value: 'everyone' }, { label: 'Owners', value: 'owners' }, { label: 'Librarians', value: 'librarians' }, { label: 'Students', value: 'students' }]}
          value={audience} onChange={setAudience} style={{ marginBottom: 14 }}
        />
        <Field label="Title" icon="megaphone-outline" value={title} onChangeText={setTitle} placeholder="e.g. Scheduled maintenance on Sunday" required />
        <Field label="Message" value={message} onChangeText={setMessage} placeholder="What should everyone know?" multiline required />
        <Note text="Delivered as an in-app notification. No SMS, email or push messages are sent." />
        <ActionButton label="Send announcement" icon="send" onPress={submit} loading={send.isPending} style={{ marginTop: 14 }} />
      </SectionCard>

      <SectionCard title="Previous announcements" padded={false}>
        <QueryState query={history} skeletonRows={3}>
          {(history.data ?? []).length === 0 ? (
            <EmptyState compact icon="megaphone-outline" title="No announcements yet" />
          ) : (history.data ?? []).map((a, i, arr) => (
            <View key={a.id} style={[styles.item, i < arr.length - 1 && styles.border]}>
              <View style={styles.itemHead}>
                <Text style={styles.itemTitle} numberOfLines={1}>{a.title}</Text>
                <StatusPill status="delivered" label={titleCase(a.audience)} />
              </View>
              <Text style={styles.itemMsg} numberOfLines={3}>{a.message}</Text>
              <Text style={styles.itemMeta}>
                {fmtDateTime(a.created_at)}{a.recipients !== undefined ? ` · delivered to ${a.recipients}` : ''}
              </Text>
            </View>
          ))}
        </QueryState>
      </SectionCard>

      <ConfirmSheet
        visible={confirm} title="Send to all selected users?" icon="megaphone-outline" confirmLabel="Send" loading={send.isPending}
        message={`"${title.trim()}" goes to ${audience === 'everyone' ? 'every owner, librarian and student' : `all ${audience}`} on LivConnect.`}
        onClose={() => setConfirm(false)}
        onConfirm={() => send.mutate({ title: title.trim(), message: message.trim(), audience }, {
          onSuccess: (r: any) => {
            setConfirm(false); setTitle(''); setMessage('');
            addToast({ type: 'success', message: r?.recipients !== undefined ? `Sent to ${r.recipients} people` : 'Announcement sent' });
          },
          onError: (e) => addToast({ type: 'error', message: errorMessage(e) }),
        })}
      />
    </Page>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', color: UI.textBody, marginBottom: 8 },
  item: { padding: 16 },
  border: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemTitle: { flex: 1, fontSize: 15, fontWeight: '800', color: UI.text },
  itemMsg: { fontSize: 13, color: UI.textMuted, marginTop: 4, lineHeight: 18 },
  itemMeta: { fontSize: 11.5, color: UI.textFaint, marginTop: 6 },
});

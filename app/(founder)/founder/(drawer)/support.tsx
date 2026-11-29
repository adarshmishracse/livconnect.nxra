import React, { useMemo, useState } from 'react';
import { View, FlatList, RefreshControl, StyleSheet, Text, Pressable, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import { Product, UI, CardShadow } from '../../../../src/constants/colors';
import {
  FilterChips, EmptyState, ErrorState, SkeletonList, StatusPill, Field, ActionButton, Tap, ROLE_LABEL, fmtDateTime, relTime, titleCase, errorMessage,
} from '../../../../src/components/common';
import { useFounderSupport, useUpdateSupport } from '../../../../src/hooks/useFounder';
import type { FounderSupport } from '../../../../src/services/founder.service';
import { useUIStore } from '../../../../src/store/uiStore';

type F = 'open' | 'closed' | 'all';

export default function FounderSupportInbox() {
  const q = useFounderSupport();
  const [filter, setFilter] = useState<F>('open');
  const [selected, setSelected] = useState<FounderSupport | null>(null);
  const all = q.data ?? [];
  const items = useMemo(() => all.filter((s) => filter === 'all' || s.status === filter), [all, filter]);
  const openCount = all.filter((s) => s.status === 'open').length;

  return (
    <View style={styles.flex}>
      <View style={{ padding: 16, paddingBottom: 4 }}>
        <FilterChips
          options={[{ label: 'Open', value: 'open', count: openCount }, { label: 'Closed', value: 'closed', count: all.length - openCount }, { label: 'All', value: 'all', count: all.length }]}
          value={filter} onChange={setFilter}
        />
      </View>
      {q.isLoading ? <View style={{ padding: 16 }}><SkeletonList /></View> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
        <FlatList
          data={items} keyExtractor={(s) => s.id} contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} tintColor={Product.blueBright} />}
          ListEmptyComponent={<EmptyState icon="help-buoy-outline" title={filter === 'open' ? 'No open requests' : 'Nothing here'} message="Technical issues and feedback from all users arrive here." />}
          renderItem={({ item }) => (
            <Tap onPress={() => setSelected(item)} style={styles.card}>
              <View style={styles.head}>
                <Text style={styles.ticket}>{item.ticket_no ?? 'Request'} · {titleCase(item.type)}</Text>
                <StatusPill status={item.status} />
              </View>
              <Text style={styles.subject} numberOfLines={1}>{item.subject}</Text>
              <Text style={styles.msg} numberOfLines={2}>{item.message}</Text>
              <Text style={styles.from} numberOfLines={1}>
                {item.full_name ?? 'User'}{item.role ? ` · ${ROLE_LABEL[item.role] ?? item.role}` : ''}{item.organization_name ? ` · ${item.organization_name}` : ''} · {relTime(item.created_at)}
              </Text>
            </Tap>
          )}
        />
      )}
      <ReplySheet item={selected} onClose={() => setSelected(null)} />
    </View>
  );
}

function ReplySheet({ item, onClose }: { item: FounderSupport | null; onClose: () => void }) {
  const update = useUpdateSupport();
  const addToast = useUIStore((s) => s.addToast);
  const [response, setResponse] = useState('');
  React.useEffect(() => { setResponse(item?.response ?? ''); }, [item]);
  if (!item) return null;
  const save = (status: 'open' | 'closed') => update.mutate({ id: item.id, status, response: response.trim() || undefined }, {
    onSuccess: () => { addToast({ type: 'success', message: status === 'closed' ? 'Request closed' : 'Reply saved' }); onClose(); },
    onError: (e) => addToast({ type: 'error', message: errorMessage(e) }),
  });
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.grabber} />
          <View style={styles.head}>
            <Text style={styles.ticket}>{item.ticket_no ?? 'Request'} · {fmtDateTime(item.created_at)}</Text>
            <StatusPill status={item.status} />
          </View>
          <Text style={[styles.subject, { fontSize: 18 }]}>{item.subject}</Text>
          <Text style={styles.from}>{item.full_name ?? 'User'}{item.phone ? ` · ${item.phone}` : ''}{item.organization_name ? ` · ${item.organization_name}` : ''}</Text>
          <Text style={[styles.msg, { marginTop: 10, color: UI.textBody }]}>{item.message}</Text>
          <Field label="Reply" value={response} onChangeText={setResponse} placeholder="Write a reply the user will see" multiline style={{ marginTop: 16 }} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <ActionButton label="Save reply" variant="secondary" onPress={() => save('open')} style={{ flex: 1 }} loading={update.isPending} />
            <ActionButton label="Reply & close" onPress={() => save('closed')} style={{ flex: 1 }} loading={update.isPending} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Product.bg },
  list: { padding: 16, paddingTop: 8, paddingBottom: 40, gap: 10, flexGrow: 1 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 14, ...CardShadow },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  ticket: { flex: 1, fontSize: 12, color: UI.textMuted, fontWeight: '600' },
  subject: { fontSize: 15.5, fontWeight: '800', color: UI.text, marginTop: 8 },
  msg: { fontSize: 13, color: UI.textMuted, marginTop: 3, lineHeight: 18 },
  from: { fontSize: 12, color: UI.textFaint, marginTop: 8 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.35)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 30 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: UI.border, marginBottom: 16 },
});

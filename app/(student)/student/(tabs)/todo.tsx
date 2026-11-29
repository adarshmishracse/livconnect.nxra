import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone, CardShadow } from '../../../../src/constants/colors';
import { useTodos, useUpdateTodo } from '../../../../src/hooks/useStudent';
import { CalendarMonth, Segmented } from '../../../../src/components/common';
import type { Todo } from '../../../../src/types/student.types';
import {
  StudentScreen, WhiteCard, Pill, PillRow, SectionTitle, EmptyBlock, LoadingBlock, ErrorBlock,
  fmtDate, isoDate, titleCase,
} from '../../../../src/components/student/ui';

type View_ = 'list' | 'week' | 'calendar';
type Filter = 'all' | 'pending' | 'done' | 'overdue' | 'high';

const PRIORITY_TONE: Record<string, keyof typeof Tone> = { high: 'error', medium: 'warning', low: 'neutral' };

export default function TodoScreen() {
  const router = useRouter();
  const { data, isLoading, isError, refetch, isRefetching } = useTodos();
  const update = useUpdateTodo();
  const [view, setView] = useState<View_>('list');
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [day, setDay] = useState<string>(isoDate(new Date()));

  const today = isoDate(new Date());
  const todos = data ?? [];
  const due = (t: Todo) => (t.due_date ?? '').slice(0, 10);
  const overdue = (t: Todo) => !t.is_done && !!t.due_date && due(t) < today;

  const counts = {
    today: todos.filter((t) => due(t) === today).length,
    pending: todos.filter((t) => !t.is_done).length,
    completed: todos.filter((t) => t.is_done).length,
    overdue: todos.filter(overdue).length,
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return todos
      .filter((t) => !q || `${t.title} ${t.subject ?? ''} ${t.description ?? ''}`.toLowerCase().includes(q))
      .filter((t) => filter === 'all' || (filter === 'pending' && !t.is_done) || (filter === 'done' && t.is_done)
        || (filter === 'overdue' && overdue(t)) || (filter === 'high' && t.priority === 'high'))
      .sort((a, b) => Number(a.is_done) - Number(b.is_done) || (due(a) || '9999').localeCompare(due(b) || '9999'));
  }, [todos, search, filter]);

  const week = useMemo(() => {
    const now = new Date();
    const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday); d.setDate(monday.getDate() + i);
      const iso = isoDate(d);
      return { iso, label: d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }), items: todos.filter((t) => due(t) === iso) };
    });
  }, [todos]);

  const marks = useMemo(() => {
    const out: Record<string, string> = {};
    todos.forEach((t) => { if (t.due_date) out[due(t)] = overdue(t) ? 'absent' : t.is_done ? 'present' : 'due'; });
    return out;
  }, [todos]);

  const toggle = (t: Todo) => update.mutate({ id: t.id, patch: { is_done: !t.is_done } });
  const openEdit = (t?: Todo) => router.push((t ? `/student/todo-edit?id=${t.id}` : '/student/todo-edit') as any);

  return (
    <StudentScreen
      title="My to-do list"
      showBack={false}
      refreshing={isRefetching}
      onRefresh={refetch}
      right={<TouchableOpacity onPress={() => router.push('/student/notes' as any)} hitSlop={8} accessibilityLabel="Notes"><Ionicons name="document-text-outline" size={23} color={Product.blue} /></TouchableOpacity>}
      footer={<TouchableOpacity style={s.addBtn} onPress={() => openEdit()} activeOpacity={0.85}><Ionicons name="add" size={22} color="#fff" /><Text style={s.addText}>Add task</Text></TouchableOpacity>}
    >
      <View style={s.stats}>
        <Stat label="Today" value={counts.today} color={Product.blue} />
        <Stat label="Pending" value={counts.pending} color={Tone.warning.fg} />
        <Stat label="Completed" value={counts.completed} color={Tone.success.fg} />
        <Stat label="Overdue" value={counts.overdue} color={Tone.error.fg} />
      </View>

      <Segmented
        options={[{ label: 'List', value: 'list' }, { label: 'Week', value: 'week' }, { label: 'Calendar', value: 'calendar' }]}
        value={view}
        onChange={(v) => setView(v as View_)}
        style={{ marginTop: 14 }}
      />

      {isLoading ? <LoadingBlock /> : isError ? <ErrorBlock onRetry={refetch} /> : view === 'list' ? (
        <>
          <View style={s.search}>
            <Ionicons name="search" size={17} color={UI.textMuted} />
            <TextInput value={search} onChangeText={setSearch} placeholder="Search tasks or subjects" placeholderTextColor={UI.textFaint} style={s.searchInput} />
          </View>
          <PillRow>
            {(['all', 'pending', 'done', 'overdue', 'high'] as Filter[]).map((f) => (
              <Pill key={f} label={f === 'high' ? 'High priority' : titleCase(f)} active={filter === f} onPress={() => setFilter(f)} />
            ))}
          </PillRow>
          {filtered.length === 0 ? (
            <EmptyBlock icon="checkbox-outline" title={todos.length ? 'No tasks match' : 'No tasks yet'} text="Plan your study day — add your first task." action="Add task" onAction={() => openEdit()} />
          ) : (
            <WhiteCard style={{ paddingVertical: 2 }}>
              {filtered.map((t, i) => <TaskRow key={t.id} t={t} last={i === filtered.length - 1} overdue={overdue(t)} onToggle={() => toggle(t)} onPress={() => openEdit(t)} />)}
            </WhiteCard>
          )}
        </>
      ) : view === 'week' ? (
        <>
          <SectionTitle title="This week" />
          {week.map((d) => (
            <View key={d.iso} style={[s.dayCard, d.iso === today && s.dayToday]}>
              <View style={s.dayHead}>
                <Text style={[s.dayLabel, d.iso === today && { color: Product.blue }]}>{d.label}{d.iso === today ? ' · Today' : ''}</Text>
                <Text style={s.dayCount}>{d.items.length || ''}</Text>
              </View>
              {d.items.length === 0 ? <Text style={s.free}>Free</Text> : d.items.map((t) => (
                <TouchableOpacity key={t.id} style={s.weekItem} onPress={() => openEdit(t)}>
                  <Ionicons name={t.is_done ? 'checkmark-circle' : 'ellipse-outline'} size={16} color={t.is_done ? Tone.success.fg : UI.textFaint} />
                  <Text style={[s.weekTitle, t.is_done && s.done]} numberOfLines={1}>{t.title}</Text>
                  {t.subject ? <Text style={s.weekSubject}>{t.subject}</Text> : null}
                </TouchableOpacity>
              ))}
            </View>
          ))}
        </>
      ) : (
        <>
          <WhiteCard style={{ marginTop: 14 }}>
            <CalendarMonth marks={marks} selected={day} onDayPress={setDay}
              legend={[{ label: 'Due', mark: 'due' }, { label: 'Done', mark: 'present' }, { label: 'Overdue', mark: 'absent' }]} />
          </WhiteCard>
          <SectionTitle title={fmtDate(day)} />
          {todos.filter((t) => due(t) === day).length === 0 ? (
            <WhiteCard><Text style={s.free}>Nothing due this day.</Text></WhiteCard>
          ) : (
            <WhiteCard style={{ paddingVertical: 2 }}>
              {todos.filter((t) => due(t) === day).map((t, i, arr) => (
                <TaskRow key={t.id} t={t} last={i === arr.length - 1} overdue={overdue(t)} onToggle={() => toggle(t)} onPress={() => openEdit(t)} />
              ))}
            </WhiteCard>
          )}
        </>
      )}
    </StudentScreen>
  );
}

function TaskRow({ t, last, overdue, onToggle, onPress }: { t: Todo; last: boolean; overdue: boolean; onToggle: () => void; onPress: () => void }) {
  const tone = Tone[PRIORITY_TONE[t.priority ?? 'medium'] ?? 'neutral'];
  return (
    <View style={[s.task, !last && s.taskDivider]}>
      <TouchableOpacity onPress={onToggle} hitSlop={10} accessibilityLabel={t.is_done ? 'Mark not done' : 'Mark done'}>
        <Ionicons name={t.is_done ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={t.is_done ? Tone.success.fg : UI.textFaint} />
      </TouchableOpacity>
      <TouchableOpacity style={{ flex: 1 }} onPress={onPress} activeOpacity={0.6}>
        <Text style={[s.taskTitle, t.is_done && s.done]} numberOfLines={1}>{t.title}</Text>
        <View style={s.taskMeta}>
          {t.subject ? <Text style={s.subject}>{t.subject}</Text> : null}
          {t.due_date ? (
            <Text style={[s.metaText, overdue && { color: Tone.error.fg, fontWeight: '700' }]}>
              {overdue ? 'Overdue · ' : 'Due '}{fmtDate(t.due_date, false)}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
      {t.priority ? <View style={[s.prio, { backgroundColor: tone.bg }]}><Text style={[s.prioText, { color: tone.fg }]}>{titleCase(t.priority)}</Text></View> : null}
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={s.stat}>
      <Text style={[s.statValue, { color }]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  stats: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 18, paddingVertical: 14, ...CardShadow },
  stat: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 22, fontWeight: '800' },
  statLabel: { fontSize: 11.5, color: UI.textMuted, fontWeight: '600', marginTop: 2 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, height: 46, marginTop: 14, marginBottom: 10, ...CardShadow },
  searchInput: { flex: 1, fontSize: 14, color: UI.text, outlineStyle: 'none' } as any,
  task: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  taskDivider: { borderBottomWidth: 1, borderBottomColor: '#EEF2F7' },
  taskTitle: { fontSize: 15, fontWeight: '600', color: UI.text },
  done: { color: UI.textFaint, textDecorationLine: 'line-through' },
  taskMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  subject: { fontSize: 11, fontWeight: '700', color: Product.blue, backgroundColor: UI.tint, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
  metaText: { fontSize: 12, color: UI.textMuted },
  prio: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  prioText: { fontSize: 10.5, fontWeight: '800' },
  dayCard: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 8, borderWidth: 1.5, borderColor: 'transparent' },
  dayToday: { borderColor: Product.blueBright },
  dayHead: { flexDirection: 'row', justifyContent: 'space-between' },
  dayLabel: { fontSize: 14, fontWeight: '800', color: UI.text },
  dayCount: { fontSize: 12, fontWeight: '800', color: UI.textMuted },
  free: { fontSize: 12.5, color: UI.textFaint, marginTop: 4, textAlign: 'left' },
  weekItem: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  weekTitle: { flex: 1, fontSize: 13.5, color: UI.textBody, fontWeight: '500' },
  weekSubject: { fontSize: 11, color: Product.blue, fontWeight: '700' },
  addBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 14, backgroundColor: Product.blueBright },
  addText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});

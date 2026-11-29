import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Product, UI, Tone } from '../../../src/constants/colors';
import { useAddComplaint } from '../../../src/hooks/useStudent';
import { FileUploadButton } from '../../../src/components/common';
import { COMPLAINT_CATEGORIES } from '../../../src/components/student/complaintMeta';
import { Button } from '../../../src/components/ui/Button';
import { StudentScreen, WhiteCard, Field, Input, fmtDate } from '../../../src/components/student/ui';

const MAX_PHOTOS = 3;

export default function NewComplaintScreen() {
  const router = useRouter();
  const add = useAddComplaint();
  const [category, setCategory] = useState<string>();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    setError(null);
    if (!category) return setError('Choose what the complaint is about.');
    if (title.trim().length < 3) return setError('Add a short title.');
    if (description.trim().length < 10) return setError('Describe the problem in a few words (at least 10 characters).');
    add.mutate(
      { category, title: title.trim(), description: description.trim(), photos: photos.length ? photos : undefined },
      {
        onSuccess: (c) => router.replace(`/student/complaint/${c.id}` as any),
        onError: (e: any) => setError(e?.message ?? 'Could not submit the complaint.'),
      },
    );
  };

  return (
    <StudentScreen
      title="New complaint"
      footer={<Button label="Submit complaint" icon="send" onPress={submit} loading={add.isPending} fullWidth />}
    >
      <Text style={s.h}>What is it about?</Text>
      <View style={s.grid}>
        {COMPLAINT_CATEGORIES.map((c) => {
          const active = category === c.value;
          return (
            <TouchableOpacity key={c.value} style={[s.cat, active && s.catActive]} onPress={() => setCategory(c.value)} activeOpacity={0.8}>
              <Ionicons name={c.icon} size={20} color={active ? '#fff' : Product.blue} />
              <Text style={[s.catText, active && { color: '#fff' }]} numberOfLines={1}>{c.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <WhiteCard style={{ marginTop: 16 }}>
        <Field label="Title" required>
          <Input value={title} onChangeText={setTitle} placeholder="e.g. Fan not working near seat G-12" maxLength={100} />
        </Field>
        <Field label="Description" required>
          <Input value={description} onChangeText={setDescription} placeholder="What happened, where, and since when?" multiline maxLength={1000} />
        </Field>
        <Field label={`Photos (optional, up to ${MAX_PHOTOS})`}>
          <View style={s.photos}>
            {photos.map((p) => (
              <FileUploadButton key={p} value={p} variant="tile" size={84} onUploaded={() => {}}
                onRemove={() => setPhotos((list) => list.filter((x) => x !== p))} />
            ))}
            {photos.length < MAX_PHOTOS && (
              <FileUploadButton variant="tile" size={84} label="Add photo" onUploaded={(url) => setPhotos((list) => [...list, url])} />
            )}
          </View>
        </Field>
        <Text style={s.date}>Submission date: {fmtDate(new Date().toISOString())}</Text>
      </WhiteCard>
      {error ? <Text style={s.error}>{error}</Text> : null}
    </StudentScreen>
  );
}

const s = StyleSheet.create({
  h: { fontSize: 16, fontWeight: '800', color: UI.text, marginBottom: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cat: { width: '31.5%', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 4, borderWidth: 1.5, borderColor: '#E3EAF7' },
  catActive: { backgroundColor: Product.blueBright, borderColor: Product.blueBright },
  catText: { fontSize: 12, fontWeight: '700', color: UI.textBody },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  date: { fontSize: 12, color: UI.textMuted },
  error: { color: Tone.error.fg, fontSize: 13, fontWeight: '700', marginTop: 12, textAlign: 'center' },
});

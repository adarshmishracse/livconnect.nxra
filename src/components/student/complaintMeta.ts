import type { IconName } from './ui';

export const COMPLAINT_CATEGORIES: { value: string; label: string; icon: IconName }[] = [
  { value: 'electricity', label: 'Electricity', icon: 'flash-outline' },
  { value: 'wifi', label: 'Wi-Fi', icon: 'wifi-outline' },
  { value: 'seat_chair', label: 'Seat / chair', icon: 'grid-outline' },
  { value: 'cleaning', label: 'Cleaning', icon: 'sparkles-outline' },
  { value: 'noise', label: 'Noise', icon: 'volume-high-outline' },
  { value: 'water', label: 'Water', icon: 'water-outline' },
  { value: 'washroom', label: 'Washroom', icon: 'man-outline' },
  { value: 'staff_behaviour', label: 'Staff behaviour', icon: 'person-outline' },
  { value: 'other', label: 'Other', icon: 'ellipsis-horizontal-circle-outline' },
];

export function categoryLabel(v?: string | null) {
  return COMPLAINT_CATEGORIES.find((c) => c.value === v)?.label ?? (v ? v.replace(/_/g, ' ') : 'Other');
}

export function categoryIcon(v?: string | null): IconName {
  return COMPLAINT_CATEGORIES.find((c) => c.value === v)?.icon ?? 'chatbox-ellipses-outline';
}

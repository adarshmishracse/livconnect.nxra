import { create } from 'zustand';
import { useColorScheme } from 'react-native';

export type ThemeMode = 'light' | 'dark' | 'system';

interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
}

interface UIState {
  themeMode: ThemeMode;
  toasts: Toast[];
  isDrawerOpen: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  showToast: (toast: Omit<Toast, 'id'>) => void;
  addToast: (toast: { type: Toast['type']; message: string; title?: string }) => void;
  hideToast: (id: string) => void;
  setDrawerOpen: (open: boolean) => void;
}

let toastIdCounter = 0;

export const useUIStore = create<UIState>((set) => ({
  themeMode: 'system',
  toasts: [],
  isDrawerOpen: false,

  setThemeMode: (themeMode) => set({ themeMode }),

  showToast: (toast) => {
    const id = `toast_${++toastIdCounter}`;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 4000);
  },

  addToast: ({ type, message, title }) => {
    const id = `toast_${++toastIdCounter}`;
    const toast: Toast = { id, type, title: title ?? message, message };
    set((state) => ({ toasts: [...state.toasts, toast] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 4000);
  },

  hideToast: (id) => set((state) => ({
    toasts: state.toasts.filter((t) => t.id !== id),
  })),

  setDrawerOpen: (isDrawerOpen) => set({ isDrawerOpen }),
}));

export function useToast() {
  const showToast = useUIStore((s) => s.showToast);

  return {
    success: (title: string, message?: string) => showToast({ type: 'success', title, message }),
    error: (title: string, message?: string) => showToast({ type: 'error', title, message }),
    warning: (title: string, message?: string) => showToast({ type: 'warning', title, message }),
    info: (title: string, message?: string) => showToast({ type: 'info', title, message }),
  };
}

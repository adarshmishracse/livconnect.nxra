import { useQuery, useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { create } from 'zustand';
import { librarianService as svc, itemsOf } from '../services/librarian.service';

/** The library the librarian is currently working on (switcher at the top of the drawer). */
export const useLibrarianLibrary = create<{ libraryId?: string; setLibraryId: (id?: string) => void }>((set) => ({
  libraryId: undefined,
  setLibraryId: (libraryId) => set({ libraryId }),
}));

export const LK = {
  all: ['librarian'] as const,
  of: (...parts: any[]): QueryKey => ['librarian', ...parts],
};

function useLib() {
  return useLibrarianLibrary((s) => s.libraryId);
}

/** Libraries assigned to this librarian; selects the first one when nothing is chosen yet. */
export function useMyLibraries() {
  const { libraryId, setLibraryId } = useLibrarianLibrary();
  const q = useQuery({ queryKey: LK.of('libraries'), queryFn: () => svc.libraries() });
  const list = q.data ?? [];
  if (!libraryId && list.length) setTimeout(() => setLibraryId(list[0]!.id), 0);
  return { ...q, libraries: list, current: list.find((l) => l.id === libraryId) ?? list[0] };
}

export function useLibraryInfo() {
  const library_id = useLib();
  return useQuery({ queryKey: LK.of('library-info', library_id), queryFn: () => svc.libraryInfo(library_id) });
}

export function useDashboard() {
  const library_id = useLib();
  return useQuery({ queryKey: LK.of('dashboard', library_id), queryFn: () => svc.dashboard(library_id), refetchInterval: 60000 });
}

export function useShifts() {
  const library_id = useLib();
  return useQuery({ queryKey: LK.of('shifts', library_id), queryFn: async () => itemsOf(await svc.shifts({ library_id })) });
}

export function useFloors() {
  const library_id = useLib();
  return useQuery({ queryKey: LK.of('floors', library_id), queryFn: async () => itemsOf(await svc.floors({ library_id })) });
}

export function usePlans() {
  const library_id = useLib();
  return useQuery({
    queryKey: LK.of('plans', library_id),
    queryFn: async () => itemsOf(await svc.plans({ library_id })),
  });
}

/** Generic list query bound to the selected library; `fn` receives the merged params. */
export function useLibList<T = any>(name: string, fn: (q: any) => Promise<any>, params: Record<string, any> = {}, enabled = true) {
  const library_id = useLib();
  const q = { library_id, ...params };
  return useQuery({
    queryKey: LK.of(name, q),
    queryFn: async () => {
      const data = await fn(q);
      return { raw: data, items: itemsOf<T>(data) };
    },
    enabled,
  });
}

export function useDetail<T = any>(name: string, id: string | undefined, fn: (id: string) => Promise<T>) {
  return useQuery({ queryKey: LK.of(name, id), queryFn: () => fn(id!), enabled: !!id });
}

/** Mutation that refreshes every librarian query on success (data is tightly linked across screens). */
export function useLibMutation<V, R = any>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: LK.all }) });
}

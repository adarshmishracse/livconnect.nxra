import { create } from 'zustand';
import type { Library, LibraryBranch } from '../types/library.types';
import type { ShiftTemplate } from '../types/shift.types';

interface LibraryState {
  currentLibrary: Library | null;
  currentBranch: LibraryBranch | null;
  libraries: Library[];
  branches: LibraryBranch[];
  currentShifts: ShiftTemplate[];
  setCurrentLibrary: (library: Library | null) => void;
  setCurrentBranch: (branch: LibraryBranch | null) => void;
  setLibraries: (libraries: Library[]) => void;
  setBranches: (branches: LibraryBranch[]) => void;
  setCurrentShifts: (shifts: ShiftTemplate[]) => void;
  reset: () => void;
}

export const useLibraryStore = create<LibraryState>((set) => ({
  currentLibrary: null,
  currentBranch: null,
  libraries: [],
  branches: [],
  currentShifts: [],

  setCurrentLibrary: (library) => set({ currentLibrary: library }),
  setCurrentBranch: (branch) => set({ currentBranch: branch }),
  setLibraries: (libraries) => set({ libraries }),
  setBranches: (branches) => set({ branches }),
  setCurrentShifts: (shifts) => set({ currentShifts: shifts }),

  reset: () => set({
    currentLibrary: null,
    currentBranch: null,
    libraries: [],
    branches: [],
    currentShifts: [],
  }),
}));

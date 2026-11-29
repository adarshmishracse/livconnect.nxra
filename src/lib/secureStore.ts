import * as SecureStore from 'expo-secure-store';

const KEYS = {
  SELECTED_BRANCH: 'selected_branch_id',
  SELECTED_LIBRARY: 'selected_library_id',
  PUSH_TOKEN: 'push_token',
  THEME: 'app_theme',
};

export const secureStorage = {
  async get(key: string): Promise<string | null> {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },

  async set(key: string, value: string): Promise<void> {
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      // silent fail
    }
  },

  async remove(key: string): Promise<void> {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // silent fail
    }
  },

  async getSelectedBranch(): Promise<string | null> {
    return this.get(KEYS.SELECTED_BRANCH);
  },

  async setSelectedBranch(branchId: string): Promise<void> {
    return this.set(KEYS.SELECTED_BRANCH, branchId);
  },

  async getPushToken(): Promise<string | null> {
    return this.get(KEYS.PUSH_TOKEN);
  },

  async setPushToken(token: string): Promise<void> {
    return this.set(KEYS.PUSH_TOKEN, token);
  },
};

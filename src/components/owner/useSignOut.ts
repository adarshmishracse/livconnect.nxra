import { useRouter } from 'expo-router';
import { useLogout } from '../../hooks/useAuth';
import { confirmAction } from './kit';

export function useSignOut() {
  const router = useRouter();
  const logout = useLogout();
  return () =>
    confirmAction('Log out?', 'You will need your mobile number and password to log in again.', 'Log out', () =>
      logout.mutate(undefined, { onSettled: () => router.replace('/') }), true);
}

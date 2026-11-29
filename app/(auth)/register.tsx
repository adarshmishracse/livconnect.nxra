import { Redirect, useLocalSearchParams } from 'expo-router';

/** Old link target: /register?type=owner -> owner sign-up, otherwise student sign-up. */
export default function RegisterRedirect() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  return <Redirect href={(type === 'owner' ? '/(auth)/register-owner' : '/(auth)/register-student') as any} />;
}

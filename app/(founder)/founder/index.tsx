import { Redirect } from 'expo-router';

export default function FounderIndex() {
  return <Redirect href={'/founder/dashboard' as any} />;
}

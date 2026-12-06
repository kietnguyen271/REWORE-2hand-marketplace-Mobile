import { useLocalSearchParams } from 'expo-router';
import { ForgotPasswordScreen } from '@/screens/auth/AuthScreens';

export default function ForgotPasswordRoute() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  return <ForgotPasswordScreen initialEmail={typeof email === 'string' ? email : undefined} />;
}

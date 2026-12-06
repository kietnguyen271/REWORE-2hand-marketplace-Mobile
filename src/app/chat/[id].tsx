import { useLocalSearchParams } from 'expo-router';
import { ChatThreadScreen } from '@/screens/buyer/ChatThreadScreen';

export default function ChatThreadRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatThreadScreen id={id} />;
}

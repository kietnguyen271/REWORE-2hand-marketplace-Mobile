import { useLocalSearchParams } from 'expo-router';
import { OrderDetailScreen } from '@/screens/buyer/OrderDetailScreen';

export default function OrderDetailRoute() {
  const { id, placed } = useLocalSearchParams<{ id: string; placed?: string }>();
  return <OrderDetailScreen id={id} placed={placed === '1'} />;
}

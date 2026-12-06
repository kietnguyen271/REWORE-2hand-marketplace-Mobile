import { useLocalSearchParams } from 'expo-router';
import { OrderDetailScreen } from '@/screens/buyer/OrderDetailScreen';

export default function OrderDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <OrderDetailScreen id={id} />;
}

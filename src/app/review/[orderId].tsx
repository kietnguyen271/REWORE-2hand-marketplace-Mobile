import { useLocalSearchParams } from 'expo-router';
import { ReviewScreen } from '@/screens/buyer/ReviewScreen';

export default function ReviewRoute() {
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  return <ReviewScreen orderId={orderId} />;
}

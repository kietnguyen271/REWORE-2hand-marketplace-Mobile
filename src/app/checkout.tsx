import { useLocalSearchParams } from 'expo-router';
import { CheckoutScreen } from '@/screens/buyer/CheckoutScreen';

export default function CheckoutRoute() {
  const { productId, orderId } = useLocalSearchParams<{ productId?: string; orderId?: string }>();
  return <CheckoutScreen productId={productId ?? ''} orderId={orderId} />;
}

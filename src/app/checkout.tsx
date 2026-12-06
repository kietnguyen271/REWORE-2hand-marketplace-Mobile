import { useLocalSearchParams } from 'expo-router';
import { CheckoutScreen } from '@/screens/buyer/CheckoutScreen';

export default function CheckoutRoute() {
  const { productId } = useLocalSearchParams<{ productId: string }>();
  return <CheckoutScreen productId={productId} />;
}

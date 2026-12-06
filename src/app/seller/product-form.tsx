import { useLocalSearchParams } from 'expo-router';
import { SellerProductFormScreen } from '@/screens/seller/SellerProductFormScreen';

export default function SellerProductFormRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <SellerProductFormScreen id={id} />;
}

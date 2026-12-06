import { useLocalSearchParams } from 'expo-router';
import { AuctionLiveScreen } from '@/screens/buyer/AuctionLiveScreen';

export default function AuctionLiveRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AuctionLiveScreen id={id} />;
}

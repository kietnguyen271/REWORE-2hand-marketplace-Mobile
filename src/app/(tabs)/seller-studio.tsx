import { Redirect } from 'expo-router';

// Tab "Kênh bán" trong giao diện người mua chỉ là lối tắt sang kênh người bán riêng.
export default function SellerStudioRedirect() {
  return <Redirect href={"/seller" as never} />;
}

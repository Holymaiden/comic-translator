import { Redirect, useLocalSearchParams } from 'expo-router';

import { normalizeAddress } from '@/features/translator/url';
import { ReaderScreen } from '@/screens/reader';

export default function ReaderRoute() {
  const { url } = useLocalSearchParams<{ url?: string }>();
  const address = url ? normalizeAddress(url) : null;
  return address ? <ReaderScreen key={address} url={address} /> : <Redirect href="/" />;
}

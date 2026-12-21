import { Redirect } from 'expo-router';

import { brand } from '@/brand';
import { BothSides } from '@/components/both-sides';
import { useWide } from '@/theme/use-wide';

/**
 * The pro's app and the customer's app side by side (#71): a way to show the demo, not a screen of
 * the product. It needs a wide web window; anywhere else it is back to the picker.
 */
export default function Both() {
  const wide = useWide();
  const pro = brand.config.demoPeople.find((person) => person.role === 'pro');
  const customer = brand.config.demoPeople.find((person) => person.role === 'customer');
  if (!wide || !pro || !customer) return <Redirect href="/" />;
  return <BothSides pro={pro.name} customer={customer.name} />;
}

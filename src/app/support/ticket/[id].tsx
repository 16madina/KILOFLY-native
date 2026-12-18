import { useLocalSearchParams } from 'expo-router';

import { TicketScreen } from '@/dee-care';
import { supportNav } from '@/lib/dee-care';

export default function SupportTicketScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TicketScreen nav={supportNav} id={id} />;
}

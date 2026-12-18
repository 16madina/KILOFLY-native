import { SUPPORT_EMAIL } from '@/app/settings';
import { SupportHome } from '@/dee-care';
import { supportNav } from '@/lib/dee-care';

export default function SupportScreen() {
  return <SupportHome nav={supportNav} fallbackEmail={SUPPORT_EMAIL} />;
}

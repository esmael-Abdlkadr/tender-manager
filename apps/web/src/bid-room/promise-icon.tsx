import {
  Briefcase,
  CalendarDays,
  Clock,
  FileText,
  Landmark,
  ListChecks,
  type LucideIcon,
  PoundSterling,
  ShieldCheck,
  Users,
} from 'lucide-react';

const icons: Partial<Record<string, LucideIcon>> = {
  price: PoundSterling,
  functions: ListChecks,
  finance: Landmark,
  'past-work': Briefcase,
  team: Users,
  start: CalendarDays,
  insurance: ShieldCheck,
  deadline: Clock,
};

type PromiseIconProps = { promiseId: string };

export function PromiseIcon({ promiseId }: PromiseIconProps) {
  const Icon = icons[promiseId] ?? FileText;
  return <Icon aria-hidden size={17} strokeWidth={1.75} />;
}

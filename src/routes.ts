import {
  Calendar,
  Cpu,
  Download,
  HeartPulse,
  HelpCircle,
  Home,
  Layers,
  MessageSquareText,
  Shield,
  Truck,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';

export interface RouteMeta {
  path: string;
  label: string;
  pageTitle: string;
  section: 'core' | 'modules' | 'audit';
  icon: typeof Shield;
}

export const WORKSPACE_ROUTES: RouteMeta[] = [
  {
    path: '/command',
    label: 'Relief Command',
    pageTitle: 'Relief Command · Action Center',
    section: 'core',
    icon: Shield,
  },
  {
    path: '/five-day-plan',
    label: 'Five-Day Plan',
    pageTitle: 'Five-Day Relief Plan',
    section: 'core',
    icon: Calendar,
  },
  {
    path: '/resources',
    label: 'Resource Overview',
    pageTitle: 'Smart Resource Overview',
    section: 'core',
    icon: Layers,
  },
  {
    path: '/decisions',
    label: 'Why Did AI Decide?',
    pageTitle: 'Why Did the AI Decide This?',
    section: 'core',
    icon: HelpCircle,
  },
  {
    path: '/shelter',
    label: 'Shelter Operations',
    pageTitle: '01. Shelter Operations',
    section: 'modules',
    icon: Home,
  },
  {
    path: '/food',
    label: 'Food Distribution',
    pageTitle: '02. Food Distribution',
    section: 'modules',
    icon: Utensils,
  },
  {
    path: '/transport',
    label: 'Transport Command',
    pageTitle: '03. Transport Command',
    section: 'modules',
    icon: Truck,
  },
  {
    path: '/medical',
    label: 'Medical Operations',
    pageTitle: '04. Medical Operations',
    section: 'modules',
    icon: HeartPulse,
  },
  {
    path: '/budget',
    label: 'Budget Control',
    pageTitle: '05. Budget Control',
    section: 'modules',
    icon: Wallet,
  },
  {
    path: '/volunteers',
    label: 'Volunteer Shifts',
    pageTitle: '06. Volunteer Shifts',
    section: 'modules',
    icon: Users,
  },
  {
    path: '/messages',
    label: 'Messages & Updates',
    pageTitle: 'Messages & Live Updates',
    section: 'audit',
    icon: MessageSquareText,
  },
  {
    path: '/trace',
    label: 'AI Trace & Tokens',
    pageTitle: 'AI Model Call Trace & Tokens',
    section: 'audit',
    icon: Cpu,
  },
  {
    path: '/exports',
    label: 'Reports & Exports',
    pageTitle: 'Reports & Exports',
    section: 'audit',
    icon: Download,
  },
];

export function getRouteMeta(pathname: string): RouteMeta {
  return WORKSPACE_ROUTES.find((r) => r.path === pathname) ?? WORKSPACE_ROUTES[0];
}

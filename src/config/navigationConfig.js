// src/config/navigationConfig.js
import {
  Home,
  Wallet,
  MessageSquareWarning,
  Megaphone,
  Vote,
  Users,
  UserCircle,
  BookOpenCheck,
  AlertCircle,
  Landmark,
  KeyRound,
  FileText,
  Sparkles,
  BarChart3,
  TrendingUp,
  Archive,
  UserCog,
  Settings,
  Mail,
} from 'lucide-react';

// Primary mobile bottom tabs (max 4 + Menu)
export const MOBILE_PRIMARY_TABS = [
  { path: '/', labelKey: 'home', module: 'dashboard', icon: Home },
  { path: '/my-dues', labelKey: 'dues', module: 'my_dues', icon: Wallet },
  { path: '/helpdesk', labelKey: 'helpdesk', module: 'helpdesk', icon: MessageSquareWarning },
];

// Grouped navigation for Desktop Sidebar & Mobile More Drawer
export const NAV_SECTIONS = [
  {
    id: 'resident',
    titleMr: 'सभासद विभाग',
    titleEn: 'Resident Services',
    items: [
      { path: '/', labelKey: 'home', module: 'dashboard', icon: Home },
      { path: '/my-dues', labelKey: 'dues', module: 'my_dues', icon: Wallet },
      { path: '/notices', labelKey: 'notices', module: 'notices', icon: Megaphone },
      { path: '/helpdesk', labelKey: 'helpdesk', module: 'helpdesk', icon: MessageSquareWarning },
      { path: '/directory', labelKey: 'directory', module: 'directory', icon: Users },
      { path: '/profile', labelKey: 'profile', module: 'profile', icon: UserCircle },
            { path: '/polls', labelKey: 'Polls', module: 'polls', icon: Vote },

    ],
  },
  {
    id: 'admin',
    titleMr: 'व्यवस्थापन व हिशोब',
    titleEn: 'Management & Finance',
    items: [
      
      { path: '/admin/accounts', labelKey: 'accounts', module: 'accounts', icon: BookOpenCheck },
      { path: '/admin/pending-dues', labelKey: 'pendingDues', module: 'pending_dues', icon: AlertCircle },
      { path: '/admin/cashbook', labelKey: 'cashbook', module: 'cashbook', icon: Landmark },
      { path: '/admin/rent', labelKey: 'rent', module: 'rent', icon: KeyRound },
      { path: '/admin/investments', labelKey: 'investments', module: 'investments', icon: TrendingUp },
      { path: '/admin/letters', labelKey: 'letters', module: 'letters', icon: FileText },
      { path: '/admin/jatra', labelKey: 'jatra', module: 'jatra', icon: Sparkles },
      { path: '/admin/reports', labelKey: 'reports', module: 'reports', icon: BarChart3 },
    ],
  },
  {
    id: 'superadmin',
    titleMr: 'प्रशासन (Superadmin)',
    titleEn: 'System Control',
    items: [
      { path: '/admin/archive', labelKey: 'archive', module: 'archive', icon: Archive },
      { path: '/admin/members', labelKey: 'members', module: 'members_mgmt', icon: UserCog },
      { path: '/admin/email-templates', labelKey: 'Email', module: 'settings', icon: Mail },
      { path: '/admin/settings', labelKey: 'settings', module: 'settings', icon: Settings },
    ],
  },
];

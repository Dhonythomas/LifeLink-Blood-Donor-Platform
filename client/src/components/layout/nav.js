import {
  Activity, Bell, ChartColumn, ClipboardList, Droplets, HeartHandshake, History, LayoutDashboard,
  LifeBuoy, MessageSquareWarning, Plus, Search, Settings, ShieldCheck, UserRound, Users,
} from 'lucide-react';

const common = (base) => [
  { to: `${base}/notifications`, label: 'Notifications', icon: Bell },
  ...(base === '/admin' ? [] : [{ to: `${base}/support`, label: 'Support', icon: LifeBuoy }]),
  { to: `${base}/settings`, label: 'Settings', icon: Settings },
];

export const NAV = {
  DONOR: {
    title: 'Donor workspace',
    items: [
      { to: '/donor', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/donor/requests', label: 'Blood requests', icon: HeartHandshake, badge: 'pendingRequests' },
      { to: '/donor/donations', label: 'Donation history', icon: History },
      { to: '/donor/profile', label: 'My profile', icon: UserRound },
    ],
    footer: common('/donor'),
  },
  RECIPIENT: {
    title: 'Recipient workspace',
    items: [
      { to: '/recipient', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/recipient/donors', label: 'Find donors', icon: Search },
      { to: '/recipient/requests/new', label: 'New request', icon: Plus },
      { to: '/recipient/requests', label: 'My requests', icon: ClipboardList, end: true },
    ],
    footer: common('/recipient'),
  },
  ADMIN: {
    title: 'Administration',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/admin/analytics', label: 'Analytics', icon: ChartColumn },
      { to: '/admin/users', label: 'Users', icon: Users },
      { to: '/admin/verification', label: 'Donor verification', icon: ShieldCheck, badge: 'pendingVerification' },
      { to: '/admin/requests', label: 'Blood requests', icon: Droplets },
      { to: '/admin/complaints', label: 'Complaints', icon: MessageSquareWarning, badge: 'openComplaints' },
      { to: '/admin/activity', label: 'Activity log', icon: Activity },
    ],
    footer: common('/admin'),
  },
};

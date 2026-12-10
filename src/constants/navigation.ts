export interface NavItem {
  label: string;
  path: string;
  iconName:
    | 'LayoutDashboard'
    | 'BookOpen'
    | 'CalendarDays'
    | 'Briefcase'
    | 'BarChart3'
    | 'Brain'
    | 'Eye'
    | 'FileSpreadsheet'
    | 'FileDown'
    | 'ShieldAlert'
    | 'Settings';
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/', iconName: 'LayoutDashboard' },
  { label: 'Trading Journal', path: '/journal', iconName: 'BookOpen' },
  { label: 'Trade Calendar', path: '/calendar', iconName: 'CalendarDays' },
  { label: 'Positions', path: '/positions', iconName: 'Briefcase' },
  { label: 'Trading Analytics', path: '/analytics', iconName: 'BarChart3' },
  { label: 'Trading Psychology', path: '/psychology', iconName: 'Brain' },
  { label: 'Watchlist', path: '/watchlist', iconName: 'Eye' },
  { label: 'Broker Statements', path: '/statements', iconName: 'FileSpreadsheet' },
  { label: 'Reports', path: '/reports', iconName: 'FileDown' },
  { label: 'Risk Management', path: '/risk', iconName: 'ShieldAlert' },
  { label: 'Settings', path: '/settings', iconName: 'Settings' },
];

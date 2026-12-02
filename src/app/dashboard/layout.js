import { ProfileProvider } from '@/components/providers/ProfileProvider';
import DashboardShell from '@/components/layout/DashboardShell';

export default function DashboardLayout({ children }) {
  return (
    <ProfileProvider>
      <DashboardShell>{children}</DashboardShell>
    </ProfileProvider>
  );
}

import { DashboardShell } from "@/components/layout/DashboardShell";
import AuthGuard from "@/components/auth/auth-guard";
import { DashboardProvider } from "@/contexts/dashboard-context";

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <AuthGuard>
      <DashboardProvider>
        <DashboardShell>{children}</DashboardShell>
      </DashboardProvider>
    </AuthGuard>
  );
}

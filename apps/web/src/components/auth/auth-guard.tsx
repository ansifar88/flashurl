"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { notify } from "@/lib/notifications";
import type { UserRole } from "@/services/auth.service";

interface AuthGuardProps {
  children: ReactNode;
  requiredRole?: UserRole;
}

export default function AuthGuard({ children, requiredRole }: AuthGuardProps) {
  const { user, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const isRoleForbidden =
    !isLoading &&
    isAuthenticated &&
    requiredRole === "admin" &&
    user?.role !== "admin";

  useEffect(() => {
    if (isLoading) return;

    if (!isAuthenticated) {
      const explicitLogout =
        typeof window !== "undefined" &&
        sessionStorage.getItem("flashurl:explicit_logout") === "1";

      if (explicitLogout) {
        sessionStorage.removeItem("flashurl:explicit_logout");
        router.replace("/login");
        return;
      }

      const returnTo = encodeURIComponent(pathname);
      router.replace(`/login?returnTo=${returnTo}`);
      return;
    }

    if (isRoleForbidden) {
      notify.error(
        "Administrator access is required for that page.",
        "admin-forbidden",
      );
      router.replace("/dashboard");
    }
  }, [isLoading, isAuthenticated, isRoleForbidden, pathname, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="auth-loading" role="status">
        <Loader2 className="auth-loading-spinner" size={24} />
        <p>Verifying your session...</p>
      </div>
    );
  }

  if (isRoleForbidden) {
    return (
      <div className="auth-loading" role="alert">
        <ShieldAlert size={28} aria-hidden="true" />
        <p>Administrator access required. Redirecting to your dashboard...</p>
        <Link href="/dashboard" className="btn-secondary btn-sm">
          Go to User Dashboard
        </Link>
      </div>
    );
  }

  return children;
}

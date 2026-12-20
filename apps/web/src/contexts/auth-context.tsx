"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ApiError } from "@/lib/api/client";
import { notify, notifyApiError } from "@/lib/notifications";
import {
  getCurrentUser,
  login as loginService,
  logout as logoutService,
  normalizeAuthProfile,
  type AuthProfile,
  type LoginPayload,
  type UserRole,
} from "@/services/auth.service";

interface AuthContextValue {
  user: AuthProfile | null;
  role: UserRole | null;
  isAdmin: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<AuthProfile>;
  logout: () => Promise<void>;
  refreshUser: (options?: { notifyOnError?: boolean }) => Promise<void>;
  setUserProfile: (profile: AuthProfile) => void;
  clearLocalSession: (options?: { explicitLogout?: boolean }) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function isAuthFailure(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 401 || error.status === 403)
  );
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const hadAuthenticatedSessionRef = useRef(false);

  const applyUser = useCallback((next: AuthProfile | null) => {
    if (next) {
      hadAuthenticatedSessionRef.current = true;
    }
    setUser(next);
  }, []);

  const refreshUser = useCallback(
    async (options?: { notifyOnError?: boolean }) => {
      try {
        const response = await getCurrentUser();
        applyUser(response.data);
      } catch (error) {
        // Preserve session on temporary network or 5xx errors; only clear on auth failures.
        if (isAuthFailure(error)) {
          hadAuthenticatedSessionRef.current = false;
          setUser(null);
          return;
        }
        if (options?.notifyOnError) {
          notifyApiError(
            error,
            "Unable to refresh your profile right now.",
            "refresh-profile-error",
          );
        }
      }
    },
    [applyUser],
  );

  const setUserProfile = useCallback(
    (profile: AuthProfile) => {
      applyUser(normalizeAuthProfile(profile));
    },
    [applyUser],
  );

  const clearLocalSession = useCallback(
    (options?: { explicitLogout?: boolean }) => {
      hadAuthenticatedSessionRef.current = false;
      if (options?.explicitLogout && typeof window !== "undefined") {
        sessionStorage.setItem("flashurl:explicit_logout", "1");
      }
      setUser(null);
    },
    [],
  );

  useEffect(() => {
    let active = true;

    async function initializeAuth() {
      try {
        const response = await getCurrentUser();

        if (active) {
          applyUser(response.data);
        }
      } catch (error) {
        if (active) {
          hadAuthenticatedSessionRef.current = false;
          setUser(null);
          if (!isAuthFailure(error)) {
            notifyApiError(
              error,
              "Unable to verify your session right now.",
              "session-restore-error",
            );
          }
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void initializeAuth();

    return () => {
      active = false;
    };
  }, [applyUser]);

  useEffect(() => {
    const handleSessionExpired = () => {
      const wasAuthenticated = hadAuthenticatedSessionRef.current;
      hadAuthenticatedSessionRef.current = false;
      setUser(null);
      if (wasAuthenticated) {
        notify.error(
          "Your session has expired. Please sign in again.",
          "session-expired",
        );
      }
    };

    window.addEventListener("flashurl:session-expired", handleSessionExpired);

    return () => {
      window.removeEventListener(
        "flashurl:session-expired",
        handleSessionExpired,
      );
    };
  }, []);

  const login = async (payload: LoginPayload): Promise<AuthProfile> => {
    await loginService(payload);

    const response = await getCurrentUser();
    applyUser(response.data);
    return response.data;
  };

  const logout = async () => {
    hadAuthenticatedSessionRef.current = false;
    if (typeof window !== "undefined") {
      sessionStorage.setItem("flashurl:explicit_logout", "1");
    }
    try {
      await logoutService();
    } finally {
      setUser(null);
    }
  };

  const role: UserRole | null = user ? user.role : null;
  const isAdmin = role === "admin";

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        isAdmin,
        isLoading,
        isAuthenticated: Boolean(user),
        login,
        logout,
        refreshUser,
        setUserProfile,
        clearLocalSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}

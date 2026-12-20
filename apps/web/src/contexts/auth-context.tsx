"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { ApiError } from "@/lib/api/client";
import {
  getCurrentUser,
  login as loginService,
  logout as logoutService,
  type AuthProfile,
  type LoginPayload,
} from "@/services/auth.service";

interface AuthContextValue {
  user: AuthProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUserProfile: (profile: AuthProfile) => void;
  clearLocalSession: () => void;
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

  const refreshUser = useCallback(async () => {
    try {
      const response = await getCurrentUser();
      setUser(response.data);
    } catch (error) {
      // Preserve session on temporary network or 5xx errors; only clear on auth failures.
      if (isAuthFailure(error)) {
        setUser(null);
      }
    }
  }, []);

  const setUserProfile = useCallback((profile: AuthProfile) => {
    setUser(profile);
  }, []);

  const clearLocalSession = useCallback(() => {
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;

    async function initializeAuth() {
      try {
        const response = await getCurrentUser();

        if (active) {
          setUser(response.data);
        }
      } catch {
        if (active) {
          setUser(null);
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
  }, []);

  useEffect(() => {
    const handleSessionExpired = () => {
      setUser(null);
    };

    window.addEventListener("flashurl:session-expired", handleSessionExpired);

    return () => {
      window.removeEventListener(
        "flashurl:session-expired",
        handleSessionExpired,
      );
    };
  }, []);

  const login = async (payload: LoginPayload) => {
    await loginService(payload);

    const response = await getCurrentUser();
    setUser(response.data);
  };

  const logout = async () => {
    try {
      await logoutService();
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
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

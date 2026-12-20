import { apiRequest } from "@/lib/api/client";

export type UserRole = "user" | "admin";

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthProfile extends AuthUser {
  isActive: boolean;
  emailVerifiedAt: string | null;
  createdAt: string;
}

export function normalizeUserRole(role: unknown): UserRole {
  return role === "admin" ? "admin" : "user";
}

export function normalizeAuthProfile(
  profile: Omit<AuthProfile, "role"> & { role?: unknown },
): AuthProfile {
  return {
    ...profile,
    role: normalizeUserRole(profile.role),
  };
}

interface LoginResponse {
  user: AuthUser;
}

export async function login(payload: LoginPayload) {
  return apiRequest<LoginResponse>("/api/v1/users/auth/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function getCurrentUser() {
  const response = await apiRequest<
    Omit<AuthProfile, "role"> & { role?: unknown }
  >("/api/v1/users/me");

  return {
    ...response,
    data: normalizeAuthProfile(response.data),
  };
}

export async function logout() {
  return apiRequest<unknown>("/api/v1/users/auth/logout", {
    method: "POST",
  });
}

export async function logoutAllDevices() {
  return apiRequest<null>("/api/v1/users/auth/logout-all", {
    method: "POST",
  });
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

export interface RegisterResponse {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
  emailVerifiedAt?: string | null;
  createdAt: string;
}

export async function register(payload: RegisterPayload) {
  return apiRequest<RegisterResponse>("/api/v1/users/register", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export interface UpdateProfilePayload {
  name?: string;
  email?: string;
}

export async function updateProfile(payload: UpdateProfilePayload) {
  const response = await apiRequest<
    Omit<AuthProfile, "role"> & { role?: unknown }
  >("/api/v1/users/me", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  return {
    ...response,
    data: normalizeAuthProfile(response.data),
  };
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export async function changePassword(payload: ChangePasswordPayload) {
  return apiRequest<null>("/api/v1/users/me/password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export interface ForgotPasswordPayload {
  email: string;
}

export async function forgotPassword(payload: ForgotPasswordPayload) {
  return apiRequest<null>("/api/v1/users/auth/forgot-password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export interface ResetPasswordPayload {
  token: string;
  newPassword: string;
}

export async function resetPassword(payload: ResetPasswordPayload) {
  return apiRequest<null>("/api/v1/users/auth/reset-password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export interface VerifyEmailPayload {
  token: string;
}

export async function verifyEmail(payload: VerifyEmailPayload) {
  return apiRequest<{ emailVerifiedAt: string }>(
    "/api/v1/users/auth/verify-email",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );
}

export async function resendVerificationEmail() {
  return apiRequest<null>("/api/v1/users/auth/resend-verification", {
    method: "POST",
  });
}

export interface ActiveSession {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  lastUsedAt: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export async function getActiveSessions(signal?: AbortSignal) {
  return apiRequest<ActiveSession[]>("/api/v1/users/me/sessions", { signal });
}

export async function revokeSession(sessionId: string) {
  return apiRequest<{ revokedCurrent: boolean }>(
    `/api/v1/users/me/sessions/${encodeURIComponent(sessionId)}`,
    {
      method: "DELETE",
    },
  );
}

export interface DeleteAccountPayload {
  password: string;
}

export async function deleteAccount(payload: DeleteAccountPayload) {
  return apiRequest<null>("/api/v1/users/me", {
    method: "DELETE",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

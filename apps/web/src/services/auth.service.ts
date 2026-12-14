import { apiRequest } from "@/lib/api/client";

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface AuthProfile extends AuthUser {
  isActive: boolean;
  emailVerifiedAt: string | null;
  createdAt: string;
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
  return apiRequest<AuthProfile>("/api/v1/users/me");
}

export async function logout() {
  return apiRequest<unknown>("/api/v1/users/auth/logout", {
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

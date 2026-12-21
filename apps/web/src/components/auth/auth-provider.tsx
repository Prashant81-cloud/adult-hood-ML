"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type {
  AuthSessionData,
  ChangePasswordInput,
  LoginInput,
  PublicUser,
} from "@adulthood/shared";
import { apiFetch } from "@/lib/api-client";

interface AuthContextValue {
  user: PublicUser | null;
  isLoading: boolean;
  setUser: React.Dispatch<React.SetStateAction<PublicUser | null>>;
  refreshUser: () => Promise<PublicUser | null>;
  login: (input: LoginInput) => Promise<PublicUser>;
  changePassword: (input: ChangePasswordInput) => Promise<PublicUser>;
  logout: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = React.useState<PublicUser | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);

  const refreshUser = React.useCallback(async (): Promise<PublicUser | null> => {
    try {
      const data = await apiFetch<AuthSessionData>("/api/auth/me", {
        method: "GET",
      });
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    apiFetch<AuthSessionData>("/api/auth/me", { method: "GET" })
      .then((data) => {
        if (active) {
          setUser(data.user);
        }
      })
      .catch(() => {
        if (active) {
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const login = React.useCallback(
    async (input: LoginInput): Promise<PublicUser> => {
      const data = await apiFetch<AuthSessionData>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify(input),
        skipAutoRefresh: true,
      });
      setUser(data.user);
      setIsLoading(false);
      return data.user;
    },
    []
  );

  const changePassword = React.useCallback(
    async (input: ChangePasswordInput): Promise<PublicUser> => {
      const data = await apiFetch<AuthSessionData>("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify(input),
      });
      setUser(data.user);
      setIsLoading(false);
      return data.user;
    },
    []
  );

  const logout = React.useCallback(async (): Promise<void> => {
    try {
      await apiFetch<null>("/api/auth/logout", {
        method: "POST",
        skipAutoRefresh: true,
      });
    } finally {
      setUser(null);
      setIsLoading(false);
      router.replace("/login");
      router.refresh();
    }
  }, [router]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      setUser,
      refreshUser,
      login,
      changePassword,
      logout,
    }),
    [user, isLoading, refreshUser, login, changePassword, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

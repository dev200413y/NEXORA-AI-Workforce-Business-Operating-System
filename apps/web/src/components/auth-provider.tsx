"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest, getStoredToken, setStoredToken } from "@/lib/api";
import type { AuthSession, MeResponse, UserOut, WorkspaceMembership } from "@/lib/types";

interface AuthContextValue {
  loading: boolean;
  user: UserOut | null;
  activeWorkspace: WorkspaceMembership | null;
  memberships: WorkspaceMembership[];
  refreshSession: () => Promise<void>;
  demoLogin: (account: "retail" | "creator") => Promise<void>;
  firebaseLogin: (
    idToken: string,
    workspaceName?: string,
    googleGrant?: { email?: string | null; accessToken?: string | null; scopes?: string[] }
  ) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    full_name: string;
    password: string;
    workspace_name: string;
    workspace_type: "personal" | "creator" | "business" | "agency" | "enterprise";
  }) => Promise<void>;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserOut | null>(null);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceMembership | null>(null);
  const [memberships, setMemberships] = useState<WorkspaceMembership[]>([]);

  const applySession = useCallback((session: AuthSession) => {
    setStoredToken(session.access_token);
    setUser(session.user);
    setActiveWorkspace(session.active_workspace);
    setMemberships(session.memberships);
  }, []);

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setActiveWorkspace(null);
    setMemberships([]);
  }, []);

  const refreshSession = useCallback(async () => {
    if (!getStoredToken()) {
      // Still attempt cookie-based session check cleanly.
      try {
        const me = await apiRequest<MeResponse>("/api/v1/auth/me");
        setUser(me.user);
        setActiveWorkspace(me.active_workspace);
        setMemberships(me.memberships);
      } catch {
        clearSession();
      } finally {
        setLoading(false);
      }
      return;
    }
    try {
      const me = await apiRequest<MeResponse>("/api/v1/auth/me");
      setUser(me.user);
      setActiveWorkspace(me.active_workspace);
      setMemberships(me.memberships);
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const demoLogin = useCallback(
    async (account: "retail" | "creator") => {
      const session = await apiRequest<AuthSession>("/api/v1/auth/demo", {
        method: "POST",
        body: JSON.stringify({ account }),
      });
      applySession(session);
    },
    [applySession]
  );

  const firebaseLogin = useCallback(
    async (
      idToken: string,
      workspaceName?: string,
      googleGrant?: { email?: string | null; accessToken?: string | null; scopes?: string[] }
    ) => {
      const session = await apiRequest<AuthSession>("/api/v1/auth/firebase", {
        method: "POST",
        body: JSON.stringify({
          id_token: idToken,
          workspace_name: workspaceName?.trim() || undefined,
        }),
      });
      applySession(session);
      // Persist the Google OAuth access token from the SAME sign-in popup and mark
      // Gmail / Calendar / Drive & Sheets connected immediately (zero second popup!).
      if (googleGrant?.accessToken) {
        try {
          window.sessionStorage.setItem("nexora_google_token", googleGrant.accessToken);
        } catch {
          // Ignore storage errors
        }
        try {
          await apiRequest("/api/v1/integrations/google/firebase-connect", {
            method: "POST",
            body: JSON.stringify({
              email: googleGrant.email || session.user.email,
              scopes: googleGrant.scopes || [],
            }),
          });
        } catch {
          // Non-fatal: login still succeeds even if user skipped workspace scopes
        }
      }
    },
    [applySession]
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await apiRequest<AuthSession>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      applySession(session);
    },
    [applySession]
  );

  const register = useCallback(
    async (payload: {
      email: string;
      full_name: string;
      password: string;
      workspace_name: string;
      workspace_type: "personal" | "creator" | "business" | "agency" | "enterprise";
    }) => {
      const session = await apiRequest<AuthSession>("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      applySession(session);
    },
    [applySession]
  );

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      const session = await apiRequest<AuthSession>("/api/v1/auth/switch-workspace", {
        method: "POST",
        body: JSON.stringify({ workspace_id: workspaceId }),
      });
      applySession(session);
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors on sign-out.
    } finally {
      try {
        window.sessionStorage.removeItem("nexora_google_token");
      } catch {
        // Ignore storage errors
      }
      clearSession();
    }
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        loading,
        user,
        activeWorkspace,
        memberships,
        refreshSession,
        demoLogin,
        firebaseLogin,
        login,
        register,
        switchWorkspace,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { logoutSession } from "./api";
import { hydrateTrainingFromServer } from "./onboarding";
import { clearWelcomePlayedForUser } from "../components/AminaAvatar";

const TOKEN_KEY = "amina_team_token";
const USER_KEY = "amina_team_user";
const ROLE_KEY = "amina_team_role";
const SESSION_KEY = "amina_team_session";

export type UserRole = "admin" | "user";

type AuthContextValue = {
  user: string | null;
  role: UserRole;
  token: string | null;
  isAdmin: boolean;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStored(): { user: string | null; token: string | null; role: UserRole } {
  const role = sessionStorage.getItem(ROLE_KEY);
  return {
    user: sessionStorage.getItem(USER_KEY),
    token: sessionStorage.getItem(TOKEN_KEY),
    role: role === "admin" ? "admin" : "user",
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const stored = loadStored();
  const [user, setUser] = useState<string | null>(stored.user);
  const [token, setToken] = useState<string | null>(stored.token);
  const [role, setRole] = useState<UserRole>(stored.role);

  useEffect(() => {
    if (!token) return;
    fetch("/api/v1/auth/me", { headers: { Authorization: `Bearer ${token}` } })
      .then(async (r) => {
        if (!r.ok) return null;
        const raw = await r.text();
        try {
          return JSON.parse(raw) as { username?: string; role?: string; session_id?: string };
        } catch {
          return null;
        }
      })
      .then((data) => {
        if (!data?.username) return;
        setUser(data.username);
        const r = data.role === "admin" ? "admin" : "user";
        setRole(r);
        sessionStorage.setItem(USER_KEY, data.username);
        sessionStorage.setItem(ROLE_KEY, r);
        if (data.session_id) sessionStorage.setItem(SESSION_KEY, data.session_id);
        void hydrateTrainingFromServer(data.username);
      })
      .catch(() => {});
  }, [token]);

  const signIn = useCallback(async (username: string, password: string) => {
    const r = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const raw = await r.text();
    let data: {
      access_token?: string;
      username?: string;
      role?: string;
      session_id?: string;
      detail?: string;
    } = {};
    try {
      data = raw ? (JSON.parse(raw) as typeof data) : {};
    } catch {
      throw new Error("Server error — please try again.");
    }
    if (!r.ok) {
      throw new Error(typeof data.detail === "string" ? data.detail : "Invalid username or password");
    }
    const nextToken = data.access_token ?? "";
    const nextUser = data.username ?? "";
    const nextRole: UserRole = data.role === "admin" ? "admin" : "user";
    sessionStorage.setItem(TOKEN_KEY, nextToken);
    sessionStorage.setItem(USER_KEY, nextUser);
    sessionStorage.setItem(ROLE_KEY, nextRole);
    if (data.session_id) sessionStorage.setItem(SESSION_KEY, data.session_id);
    clearWelcomePlayedForUser(nextUser);
    setToken(nextToken);
    setUser(nextUser);
    setRole(nextRole);
    void hydrateTrainingFromServer(nextUser);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await logoutSession();
    } catch {
      /* still clear local session */
    }
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(ROLE_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    clearWelcomePlayedForUser(sessionStorage.getItem(USER_KEY));
    setToken(null);
    setUser(null);
    setRole("user");
  }, []);

  const value = useMemo(
    () => ({ user, role, token, isAdmin: role === "admin", signIn, signOut }),
    [user, role, token, signIn, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth required");
  return ctx;
}

export function getAuthToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

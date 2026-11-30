import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { authMeResponseSchema, type AuthMeResponse } from "../../shared/auth.js";
import { fetchWithSession } from "../lib/api.js";

interface AuthContextValue {
  account: AuthMeResponse | null;
  loading: boolean;
  setAccount: (account: AuthMeResponse | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<AuthMeResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void fetchWithSession("/api/v1/auth/me")
      .then(async (response) => {
        if (response.status === 401) return null;
        if (!response.ok) throw new Error("Your account could not be checked.");
        return authMeResponseSchema.parse(await response.json());
      })
      .then((result) => {
        if (active) setAccount(result);
      })
      .catch(() => {
        if (active) setAccount(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const signOut = useCallback(async () => {
    const response = await fetch("/api/v1/auth/logout", { method: "POST" });
    if (!response.ok) throw new Error("Could not sign out. Please try again.");
    setAccount(null);
  }, []);

  const value = useMemo(
    () => ({ account, loading, setAccount, signOut }),
    [account, loading, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthSession() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuthSession must be used inside AuthProvider.");
  return value;
}

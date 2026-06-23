import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchUnreadMessageCount } from "./api";
import { useAuth } from "./auth";

type Ctx = {
  total: number;
  refresh: () => Promise<void>;
};

const MessageUnreadContext = createContext<Ctx>({
  total: 0,
  refresh: async () => {},
});

const POLL_MS = 5000;

export function MessageUnreadProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [total, setTotal] = useState(0);

  const refresh = useCallback(async () => {
    if (!user) {
      setTotal(0);
      return;
    }
    if (document.visibilityState !== "visible") return;
    try {
      const data = await fetchUnreadMessageCount();
      setTotal(data.total);
    } catch {
      /* ignore */
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setTotal(0);
      return;
    }
    void refresh();
    const id = window.setInterval(() => void refresh(), POLL_MS);
    return () => window.clearInterval(id);
  }, [user, refresh]);

  return (
    <MessageUnreadContext.Provider value={{ total, refresh }}>{children}</MessageUnreadContext.Provider>
  );
}

export function useMessageUnread() {
  return useContext(MessageUnreadContext);
}

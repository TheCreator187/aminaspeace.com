import { Navigate } from "react-router-dom";
import { useAuth } from "../lib/auth";

export function AdminRoute({ children }: { children: React.ReactNode }) {
  const { role } = useAuth();
  if (role !== "admin") {
    return <Navigate to="/" replace />;
  }
  return children;
}

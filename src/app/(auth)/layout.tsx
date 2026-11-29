import type { ReactNode } from "react";

// Give instant navigation validation a shared layout boundary for the auth routes.
export default function AuthLayout({ children }: { children: ReactNode }) {
  return children;
}

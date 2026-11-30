import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cookies } from "next/headers";
import type { CSSProperties, ReactNode } from "react";
import { currentAccount } from "@/modules/auth/server/viewer";
import { logout } from "@/modules/auth/features/sign-in/actions";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { WorkspaceHeader } from "@/components/layout/workspace-header";
import { readSidebarWidth, sidebarWidthCookie } from "@/components/layout/sidebar-preferences";

export const instant = false;

export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  await connection();
  const account = await currentAccount();
  if (!account) redirect("/sign-in");
  if (account.role === "PUBLIC") redirect("/search");
  const sidebarWidth = readSidebarWidth((await cookies()).get(sidebarWidthCookie)?.value);

  return (
    <SidebarProvider
      defaultOpen
      style={{ "--sidebar-width": `${sidebarWidth}px` } as CSSProperties}
    >
      <AppSidebar
        name={account.name}
        accountId={account.id}
        role={account.role}
        logout={logout}
        sidebarWidth={sidebarWidth}
      />

      <SidebarInset className="min-w-0 bg-page">
        <WorkspaceHeader />
        <div
          id="main-content"
          className="viewport-gutter viewport-bottom mx-auto w-full max-w-[1600px] flex-1 pt-8 sm:p-6 lg:p-8"
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

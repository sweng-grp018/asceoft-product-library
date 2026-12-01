import Link from "next/link";
import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { ArrowLeft, LogOut } from "lucide-react";
import { currentAccount } from "@/modules/auth/server/viewer";
import { defaultHomePath } from "@/modules/auth/server/permissions";
import { AccountDetails } from "@/modules/auth/components/account-details";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { logout } from "@/modules/auth/features/sign-in/actions";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { ThemeToggle } from "@/components/layout/theme-toggle";
export const instant = false;
export const metadata: Metadata = { title: "Profile" };
export default async function Account() {
  await connection();
  const account = await currentAccount();
  if (!account) redirect("/sign-in");
  return (
    <main className="viewport-gutter viewport-top viewport-bottom mx-auto flex w-full max-w-3xl flex-col gap-8 sm:py-8">
      <div className="flex items-center justify-between gap-3">
        <Brand href="/search" />
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <ConfirmActionDialog
            trigger={
              <Button variant="outline">
                <LogOut data-icon="inline-start" aria-hidden />
                Sign out
              </Button>
            }
            title="Sign out?"
            description="You’ll need to sign in again to access your profile."
            confirmLabel="Sign out"
            action={logout}
          />
        </div>
      </div>
      <Link
        href={defaultHomePath(account.role)}
        className="inline-flex w-fit items-center gap-2 text-sm text-brand hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Back to {account.role === "PUBLIC" ? "products" : "workspace"}
      </Link>
      <AccountDetails account={account} />
    </main>
  );
}

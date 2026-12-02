import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/modules/auth/components/auth-shell";
import { SignInForm } from "@/modules/auth/features/sign-in/sign-in-form";
import { currentAccount } from "@/modules/auth/server/viewer";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [account, { error }] = await Promise.all([currentAccount(), searchParams]);
  if (account) redirect("/overview");

  return (
    <AuthShell>
      <SignInForm
        error={
          error ? (
            <p role="alert" className="text-sm text-destructive">
              We couldn’t sign you in. Check your email and password and try again.
            </p>
          ) : null
        }
      />
    </AuthShell>
  );
}

import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { House, LayoutDashboard, PackageSearch } from "lucide-react";
import { Button } from "@/components/ui/button";
import { auth } from "@/modules/auth/server/session";

function HomeLink() {
  return (
    <Button asChild variant="brand">
      <Link href="/">
        <House data-icon="inline-start" aria-hidden />
        Go to home
      </Link>
    </Button>
  );
}

async function AccountHomeLink() {
  await connection();
  if (!(await auth())?.accessToken) return <HomeLink />;

  return (
    <Button asChild variant="brand">
      <Link href="/overview">
        <LayoutDashboard data-icon="inline-start" aria-hidden />
        Go to overview
      </Link>
    </Button>
  );
}

export default function NotFound() {
  return (
    <main className="viewport-gutter viewport-bottom mx-auto flex w-full max-w-xl flex-col gap-4 pt-16">
      <h1 className="text-2xl font-semibold text-brand-ink">Page not found</h1>
      <p className="text-sm text-ink-muted">
        The page may have moved or the link may be incorrect.
      </p>
      <div className="flex flex-wrap gap-3">
        <Suspense fallback={<HomeLink />}>
          <AccountHomeLink />
        </Suspense>
        <Button asChild variant="outline">
          <Link href="/search">
            <PackageSearch data-icon="inline-start" aria-hidden />
            Browse products
          </Link>
        </Button>
      </div>
    </main>
  );
}

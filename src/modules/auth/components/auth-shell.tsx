import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight, Library, ScanLine, Search } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="auth-shell grid min-h-dvh bg-background lg:h-dvh lg:grid-cols-[44%_56%] lg:overflow-hidden">
      <aside className="relative hidden min-h-0 flex-col overflow-hidden bg-brand-strong p-9 text-white lg:flex xl:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-48 -right-40 size-[38rem] rounded-full border border-white/10"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -right-32 -bottom-64 size-[42rem] rounded-full border border-white/10"
        />
        <div className="relative">
          <Brand href="/search" inverse />
        </div>
        <div className="relative my-auto flex min-h-0 flex-col gap-5 py-8">
          <span className="text-[10px] font-semibold tracking-[0.22em] text-white/65">
            FOR TEAMS THAT MANAGE PRODUCTS
          </span>
          <h2 className="max-w-md text-[clamp(2rem,3.8vw,4rem)] leading-[1.08] font-semibold tracking-tight">
            Every product.
            <br />
            One shared list.
          </h2>
          <p className="max-w-xs text-sm leading-relaxed text-white/75">
            Keep product details and reference photos easy for your team to find.
          </p>
          <div className="auth-art relative my-3 flex items-center justify-center">
            <div
              aria-hidden
              className="absolute size-52 rounded-full bg-white/5 ring-1 ring-white/10 xl:size-64"
            />
            <Image
              src="/images/colorfulChips.webp"
              alt="A colorful collection of product packaging"
              width={600}
              height={283}
              priority
              unoptimized
              className="relative max-h-[26vh] w-full max-w-sm object-contain drop-shadow-2xl"
            />
          </div>
          <div className="flex flex-wrap gap-2 text-[11px] text-white/85">
            <span className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5">
              <Library className="size-3.5" aria-hidden />
              Organize
            </span>
            <span className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5">
              <Search className="size-3.5" aria-hidden />
              Discover
            </span>
            <span className="flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5">
              <ScanLine className="size-3.5" aria-hidden />
              Recognize
            </span>
          </div>
        </div>
        <p className="relative text-xs text-white/55">See it. Search it. Know it.</p>
      </aside>
      <section className="auth-panel viewport-gutter viewport-top viewport-bottom flex min-h-0 min-w-0 flex-col sm:px-10 sm:py-8 lg:overflow-y-auto lg:overscroll-contain lg:px-12">
        <div className="auth-mobile-header mb-6 flex items-center justify-between gap-2">
          <div className="min-w-0 lg:hidden">
            <Brand href="/search" />
          </div>
          <div className="flex shrink-0 items-center gap-1 lg:w-full lg:justify-between">
            <Link
              href="/search"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-xs font-medium text-brand hover:underline sm:px-2"
            >
              <Library className="size-4" aria-hidden />
              Browse products
              <ArrowUpRight className="hidden size-3.5 sm:block" aria-hidden />
            </Link>
            <ThemeToggle />
          </div>
        </div>
        <div className="auth-content mx-auto my-auto flex w-full max-w-[400px] flex-col gap-6 py-2">
          {children}
        </div>
        <p className="mt-5 shrink-0 text-center text-[11px] text-ink-muted">
          Lensistry · Your product library
        </p>
      </section>
    </main>
  );
}

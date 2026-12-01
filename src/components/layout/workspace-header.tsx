"use client";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { accountPages, storePages, workspaceLabel } from "./navigation";
import { ThemeToggle } from "./theme-toggle";

export function WorkspaceHeader() {
  const pathname = usePathname();
  const title =
    [...storePages, ...accountPages].find(
      (page) => pathname === page.href || pathname.startsWith(`${page.href}/`),
    )?.label ?? workspaceLabel;
  return (
    <header className="viewport-gutter viewport-top flex min-h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-background pb-4 sm:py-2 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <SidebarTrigger size="icon-lg" />
        <Separator orientation="vertical" className="h-4" />
        <span className="hidden text-xs text-ink-muted sm:inline">{workspaceLabel}</span>
        <ChevronRight aria-hidden className="hidden size-3 text-ink-muted sm:block" />
        <span className="truncate text-xs font-medium text-brand-ink">{title}</span>
      </div>
      <ThemeToggle />
    </header>
  );
}

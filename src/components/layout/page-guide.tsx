"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, BookOpen, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarMenuButton } from "@/components/ui/sidebar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { accountPages, appPurpose, visibleStorePages } from "./navigation";

const signOut = "Use Sign out in the sidebar when you finish on a shared device.";

export function PageGuide({
  role,
  onVisit,
  className,
}: {
  role: string;
  onVisit: () => void;
  className: string;
}) {
  const [open, setOpen] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");
  const pages = [...visibleStorePages(role), ...accountPages];
  async function copyTable() {
    const markdown = [
      appPurpose,
      "",
      "| Page | What it does | Example |",
      "| --- | --- | --- |",
      ...pages.map((page) => `| ${page.label} | ${page.purpose} | ${page.example} |`),
      "",
      signOut,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(markdown);
      setCopyMessage("Page guide copied.");
    } catch {
      setCopyMessage("Could not copy. You can select the guide text.");
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        setCopyMessage("");
      }}
    >
      <DialogTrigger asChild>
        <SidebarMenuButton className={className}>
          <BookOpen aria-hidden />
          <span>Page guide</span>
        </SidebarMenuButton>
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto p-5 sm:max-w-3xl sm:p-6">
        <DialogHeader className="pr-7">
          <DialogTitle>Page guide</DialogTitle>
          <DialogDescription>{appPurpose}</DialogDescription>
        </DialogHeader>
        <ul className="grid gap-3 sm:grid-cols-2">
          {pages.map(({ icon: Icon, ...page }) => (
            <li
              key={page.href}
              className="flex min-w-0 flex-col gap-2 rounded-lg border border-line p-4"
            >
              <Link
                className="inline-flex w-fit items-center gap-2 font-semibold text-brand hover:underline"
                href={page.href}
                onClick={() => {
                  setOpen(false);
                  onVisit();
                }}
              >
                <Icon className="size-4" aria-hidden />
                {page.label}
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
              <p>{page.purpose}</p>
              <p className="text-xs leading-relaxed text-ink-muted">{page.example}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-ink-muted">{signOut}</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={copyTable}>
            <Copy data-icon="inline-start" />
            Copy as Markdown
          </Button>
          <p role="status" className="text-xs text-muted-foreground">
            {copyMessage}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

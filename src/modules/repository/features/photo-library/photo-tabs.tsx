"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Images, Package, ScanSearch } from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SectionTab, SectionTabsList } from "@/components/layout/section-tabs";
import {
  parsePhotoTab,
  photoLibraryHref,
  photoTabCookie,
  type PhotoTab,
} from "./photo-library-location";

function rememberPhotoTab(tab: PhotoTab) {
  document.cookie = `${photoTabCookie}=${tab}; path=/; max-age=31536000; SameSite=Lax`;
}

export function PhotoTabs({
  active,
  explicit,
  children,
}: {
  active: PhotoTab;
  explicit: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  useEffect(() => {
    if (explicit) {
      rememberPhotoTab(active);
      return;
    }
    // A previously visited bare URL can be restored from the navigation cache.
    const saved = parsePhotoTab(
      document.cookie
        .split("; ")
        .find((part) => part.startsWith(`${photoTabCookie}=`))
        ?.split("=")[1],
    );
    if (saved && saved !== active) router.replace(photoLibraryHref(saved), { scroll: false });
  }, [active, explicit, router]);

  return (
    <Tabs
      value={active}
      activationMode="manual"
      className="gap-5"
      onValueChange={(value) => {
        const tab = parsePhotoTab(value);
        if (!tab) return;
        rememberPhotoTab(tab);
        router.push(photoLibraryHref(tab), { scroll: false });
      }}
    >
      <SectionTabsList aria-label="Photo library">
        <SectionTab value="shelf">
          <Images aria-hidden />
          Shelf photos
        </SectionTab>
        <SectionTab value="products">
          <Package aria-hidden />
          Product photos
        </SectionTab>
        <SectionTab value="search">
          <ScanSearch aria-hidden />
          Photo search
        </SectionTab>
      </SectionTabsList>
      <TabsContent value={active}>{children}</TabsContent>
    </Tabs>
  );
}

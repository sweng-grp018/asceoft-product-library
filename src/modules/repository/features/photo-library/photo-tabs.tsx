"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function PhotoTabs({
  active,
  children,
}: {
  active: "products" | "shelf" | "search";
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <Tabs
      value={active}
      activationMode="manual"
      className="gap-5"
      onValueChange={(tab) =>
        router.push(tab === "shelf" ? "/repository" : `/repository?tab=${tab}`, {
          scroll: false,
        })
      }
    >
      <TabsList aria-label="Photo library" className="h-auto min-h-10 flex-wrap">
        <TabsTrigger value="shelf" className="px-3">
          Shelf photos
        </TabsTrigger>
        <TabsTrigger value="products" className="px-3">
          Product photos
        </TabsTrigger>
        <TabsTrigger value="search" className="px-3">
          Photo search
        </TabsTrigger>
      </TabsList>
      <TabsContent value={active}>{children}</TabsContent>
    </Tabs>
  );
}

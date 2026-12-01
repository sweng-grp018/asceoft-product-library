import type { ComponentProps } from "react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";

export function SectionTabsList(props: Omit<ComponentProps<typeof TabsList>, "className">) {
  return (
    <TabsList {...props} className="h-auto! min-h-11 max-w-full flex-wrap justify-start gap-1" />
  );
}

export function SectionTab(props: Omit<ComponentProps<typeof TabsTrigger>, "className">) {
  return <TabsTrigger {...props} className="h-10 w-32 flex-none px-2 text-xs sm:w-36 sm:text-sm" />;
}

import type { ComponentProps } from "react";
import { cn } from "cn";
import { Input } from "@/components/ui/input";

export function PhotoFileInput({ className, ...props }: ComponentProps<typeof Input>) {
  return (
    <Input
      {...props}
      type="file"
      className={cn(
        "h-auto py-1.5 file:mr-3 file:h-8 file:cursor-pointer file:rounded-md file:bg-brand-tint file:px-3 file:text-brand-ink file:transition-colors file:duration-150 hover:file:bg-muted active:file:bg-brand active:file:text-brand-foreground focus-visible:file:bg-muted motion-reduce:file:transition-none",
        className,
      )}
    />
  );
}

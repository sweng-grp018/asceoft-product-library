"use client";

import { useRef, useState, type ComponentProps } from "react";
import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import type { LucideIcon } from "lucide-react";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { InputGroupAddon } from "@/components/ui/input-group";

type SuggestionComboboxProps = Omit<ComponentProps<typeof ComboboxInput>, "value"> & {
  items: readonly string[];
  value: string;
  onValueChange: (value: string) => void;
  icon?: LucideIcon;
};

export function SuggestionCombobox({
  items,
  value,
  onValueChange,
  icon: Icon,
  ...inputProps
}: SuggestionComboboxProps) {
  const dialog = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const { contains } = ComboboxPrimitive.useFilter();
  const selection = !searching || items.includes(value) ? value : "";

  return (
    <Combobox
      items={items}
      value={selection || null}
      inputValue={value}
      open={open}
      openOnInputClick
      onOpenChange={(nextOpen, { reason }) => {
        if (reason === "input-change") return;
        if (nextOpen) setSearching(false);
        setOpen(nextOpen);
      }}
      onInputValueChange={(text, { reason }) => {
        if (reason !== "input-change") return;
        setSearching(true);
        // A new value is valid even when the list has no suggestions.
        setOpen(items.some((item) => contains(item, text.trim())));
        onValueChange(text);
      }}
      onValueChange={(item) => {
        if (item !== null) onValueChange(item);
      }}
    >
      <ComboboxInput
        {...inputProps}
        autoComplete="off"
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) setOpen(false);
        }}
        ref={(input) => {
          // Keep the popup inside the sheet's focus and scroll boundary.
          dialog.current = input?.closest<HTMLElement>('[role="dialog"]') ?? null;
        }}
      >
        {Icon && (
          <InputGroupAddon>
            <Icon aria-hidden />
          </InputGroupAddon>
        )}
      </ComboboxInput>
      <ComboboxContent container={dialog} className="min-w-0">
        <ComboboxList>
          {(item: string) => (
            <ComboboxItem key={item} value={item}>
              {item}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

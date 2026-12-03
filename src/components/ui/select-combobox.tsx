"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";
import { cn } from "cn";

type Option<Value extends string> = { label: string; value: Value };

export function SelectCombobox<Value extends string>({
  id,
  name,
  items,
  defaultValue,
  value,
  onValueChange,
  disabled,
  className,
}: {
  id: string;
  name?: string;
  items: readonly Option<Value>[];
  defaultValue?: Value;
  value?: Value;
  onValueChange?: (value: Value) => void;
  disabled?: boolean;
  className?: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [choice, setChoice] = useState(defaultValue);
  const selected = items.find((item) => item.value === (value ?? choice)) ?? items[0];

  useEffect(() => {
    const form = trigger.current?.form;
    if (!form || value !== undefined) return;

    const reset = () => setChoice(defaultValue);
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [defaultValue, value]);

  return (
    <Combobox
      items={items}
      name={name}
      value={selected ?? null}
      onValueChange={(item) => {
        if (!item) return;
        if (value === undefined) setChoice(item.value);
        onValueChange?.(item.value);
      }}
      disabled={disabled}
    >
      <ComboboxTrigger
        id={id}
        ref={trigger}
        render={<Button type="button" variant="outline" />}
        className={cn("min-w-0 justify-between font-normal", className)}
      >
        <span className="truncate">
          <ComboboxValue />
        </span>
      </ComboboxTrigger>
      <ComboboxContent className="min-w-44">
        <ComboboxInput aria-label="Search options" placeholder="Search options" showTrigger={false} />
        <ComboboxEmpty>No matching options</ComboboxEmpty>
        <ComboboxList>
          {(item: Option<Value>) => (
            <ComboboxItem key={item.value} value={item}>
              <span className="min-w-0 wrap-break-word">{item.label}</span>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

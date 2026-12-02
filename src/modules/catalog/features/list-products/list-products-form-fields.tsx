"use client";

import { ChevronDownIcon, FactoryIcon, QrCodeIcon } from "lucide-react";
import { cn } from "cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import type { CatalogDraft } from "./list-products.types";
import {
  BRAND_MAX_LENGTH,
  BRAND_SUGGESTIONS,
  CATEGORY_MAX_LENGTH,
  CATEGORY_SUGGESTIONS,
  DESCRIPTION_LIMIT,
  NAME_MAX_LENGTH,
} from "./list-products.data";
import {
  Field,
  sheetFieldClass,
  sheetFieldErrorId,
  sheetLeadingIconClass,
  sheetTextareaClass,
} from "./list-products-sheet-parts";

type FieldProps = {
  /**
   * Namespaces the DOM ids so the create and edit drawers can share these
   * controls without duplicate ids in a single document.
   */
  idPrefix: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
};

function errorProps(id: string, error?: string) {
  return {
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? sheetFieldErrorId(id) : undefined,
  };
}

export function SkuField({
  idPrefix,
  value = "",
  onChange,
  error,
}: {
  idPrefix: string;
  value?: string;
  onChange?: (value: string) => void;
  error?: string;
}) {
  const id = `${idPrefix}-sku`;

  return (
    <Field label="Product code" htmlFor={id} error={error}>
      <div className="relative">
        <QrCodeIcon aria-hidden className={sheetLeadingIconClass} />
        <Input
          id={id}
          readOnly={!onChange}
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          maxLength={100}
          {...errorProps(id, error)}
          placeholder="Assigned when saved"
          className={cn(sheetFieldClass, "pl-10 font-mono")}
        />
      </div>
    </Field>
  );
}

export function BrandField({ idPrefix, value, onChange, error, required }: FieldProps) {
  const id = `${idPrefix}-brand`;
  const listId = `${idPrefix}-brand-options`;

  return (
    <Field label="Brand" htmlFor={id} error={error} required={required}>
      <div className="relative">
        <FactoryIcon aria-hidden className={sheetLeadingIconClass} />
        <Input
          id={id}
          list={listId}
          maxLength={BRAND_MAX_LENGTH}
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="UFC"
          required={required}
          {...errorProps(id, error)}
          className={cn(sheetFieldClass, "pl-10")}
        />
      </div>
      <datalist id={listId}>
        {BRAND_SUGGESTIONS.map((brand) => (
          <option key={brand} value={brand} />
        ))}
      </datalist>
    </Field>
  );
}

export function NameField({ idPrefix, value, onChange, error, required }: FieldProps) {
  const id = `${idPrefix}-name`;

  return (
    <Field label="Product name" htmlFor={id} error={error} required={required}>
      <Input
        id={id}
        maxLength={NAME_MAX_LENGTH}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Banana Ketchup 320 g"
        required={required}
        {...errorProps(id, error)}
        className={sheetFieldClass}
      />
    </Field>
  );
}

export function CategoryField({ idPrefix, value, onChange }: FieldProps) {
  const id = `${idPrefix}-category`;

  return (
    <Field label="Category" htmlFor={id}>
      <InputGroup className="h-11 border-line bg-card">
        <InputGroupInput
          id={id}
          maxLength={CATEGORY_MAX_LENGTH}
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Canned goods"
        />
        <InputGroupAddon align="inline-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <InputGroupButton size="icon-sm" aria-label="Choose a category">
                <ChevronDownIcon aria-hidden />
              </InputGroupButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-44">
              <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
                {CATEGORY_SUGGESTIONS.map((category) => (
                  <DropdownMenuRadioItem key={category} value={category}>
                    {category}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );
}

export function DescriptionField({ idPrefix, value, onChange }: FieldProps) {
  const id = `${idPrefix}-description`;

  return (
    <Field label="Description" htmlFor={id} hint={`${value.length} / ${DESCRIPTION_LIMIT} chars`}>
      <Textarea
        id={id}
        rows={3}
        maxLength={DESCRIPTION_LIMIT}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="What distinguishes this item on a shelf photo?"
        className={sheetTextareaClass}
      />
    </Field>
  );
}

export function CatalogEditFields({
  idPrefix,
  draft,
  onChange,
  showDescription = true,
}: {
  idPrefix: string;
  draft: CatalogDraft;
  onChange: <K extends keyof CatalogDraft>(key: K, value: CatalogDraft[K]) => void;
  showDescription?: boolean;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <SkuField idPrefix={idPrefix} value={draft.sku} />
        <BrandField
          idPrefix={idPrefix}
          value={draft.brand}
          onChange={(value) => onChange("brand", value)}
          required
        />
      </div>
      <NameField
        idPrefix={idPrefix}
        value={draft.name}
        onChange={(value) => onChange("name", value)}
        required
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <CategoryField
          idPrefix={idPrefix}
          value={draft.category}
          onChange={(value) => onChange("category", value)}
        />
      </div>
      {showDescription && (
        <DescriptionField
          idPrefix={idPrefix}
          value={draft.description}
          onChange={(value) => onChange("description", value)}
        />
      )}
    </div>
  );
}

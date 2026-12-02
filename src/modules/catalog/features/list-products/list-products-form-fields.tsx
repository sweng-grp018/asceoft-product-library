"use client";

import { FactoryIcon, QrCodeIcon } from "lucide-react";
import { cn } from "cn";
import { SuggestionCombobox } from "@/components/ui/suggestion-combobox";
import { Input } from "@/components/ui/input";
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
  return (
    <Field label="Brand" htmlFor={id} error={error} required={required}>
      <SuggestionCombobox
        id={id}
        items={BRAND_SUGGESTIONS}
        maxLength={BRAND_MAX_LENGTH}
        value={value}
        onValueChange={onChange}
        placeholder="UFC"
        required={required}
        icon={FactoryIcon}
        className="h-11 border-line bg-card"
        {...errorProps(id, error)}
      />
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
      <SuggestionCombobox
        id={id}
        items={CATEGORY_SUGGESTIONS}
        maxLength={CATEGORY_MAX_LENGTH}
        value={value}
        onValueChange={onChange}
        placeholder="Canned goods"
        className="h-11 border-line bg-card"
      />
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

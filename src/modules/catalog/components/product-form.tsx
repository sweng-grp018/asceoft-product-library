"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Save, LoaderCircle, ArrowLeft } from "lucide-react";
import type { Product } from "@/lib/api";
import { PageHeading } from "@/components/layout/page-heading";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { SuggestionCombobox } from "@/components/ui/suggestion-combobox";
import { Textarea } from "@/components/ui/textarea";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { saveCatalogProduct } from "../features/product-management/save-product";
import {
  BRAND_MAX_LENGTH,
  BRAND_SUGGESTIONS,
  CATEGORY_MAX_LENGTH,
  CATEGORY_SUGGESTIONS,
} from "../features/list-products/list-products.data";

export function ProductForm({ title, product }: { title: string; product?: Product }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    startTransition(async () => {
      const result = await saveCatalogProduct(data, product?.id);
      if (!result.product) {
        setError(result.error ?? "We could not save this product.");
        return;
      }
      router.push(`/products/${result.product.id}`);
      router.refresh();
    });
  }
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <Link href="/products" className="flex items-center gap-2 text-sm text-brand hover:underline">
        <ArrowLeft className="size-4" aria-hidden />
        Back to products
      </Link>
      <PageHeading
        title={title}
        description="Keep the details your team needs to find the right product."
      />
      <Card className="border-line">
        <CardHeader>
          <CardTitle>Product details</CardTitle>
          <CardDescription>
            Add the pack size to the name, such as “Jasmine Rice 5 kg”.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit}>
            <FieldGroup className="gap-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="product-sku">Product code</FieldLabel>
                  <Input
                    className="h-11"
                    id="product-sku"
                    name={product ? undefined : "sku"}
                    readOnly={Boolean(product)}
                    defaultValue={product?.sku ?? ""}
                    placeholder="Assigned when saved"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="product-name">Product name *</FieldLabel>
                  <Input
                    className="h-11"
                    id="product-name"
                    name="name"
                    required
                    maxLength={200}
                    defaultValue={product?.name ?? ""}
                    placeholder="Jasmine Rice 5 kg"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="product-brand">Brand</FieldLabel>
                  <SuggestionCombobox
                    className="h-11"
                    id="product-brand"
                    name="brand"
                    items={BRAND_SUGGESTIONS}
                    maxLength={BRAND_MAX_LENGTH}
                    value={brand}
                    onValueChange={setBrand}
                    placeholder="Jolly"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="product-category">Category</FieldLabel>
                  <SuggestionCombobox
                    className="h-11"
                    id="product-category"
                    name="category"
                    items={CATEGORY_SUGGESTIONS}
                    maxLength={CATEGORY_MAX_LENGTH}
                    value={category}
                    onValueChange={setCategory}
                    placeholder="Rice & grains"
                  />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="product-description">Description</FieldLabel>
                <Textarea
                  id="product-description"
                  name="description"
                  rows={4}
                  maxLength={5000}
                  defaultValue={product?.description ?? ""}
                  placeholder="Describe the pack, size, and anything that makes it easy to recognize."
                />
              </Field>
              <FieldError>{error}</FieldError>
              <div className="flex justify-end gap-3">
                <Button asChild variant="outline" size="xl">
                  <Link href="/products">Cancel</Link>
                </Button>
                <Button type="submit" variant="brand" size="xl" disabled={pending}>
                  {pending ? (
                    <LoaderCircle className="animate-spin" data-icon="inline-start" />
                  ) : (
                    <Save data-icon="inline-start" />
                  )}
                  {pending ? "Saving…" : "Save product"}
                </Button>
              </div>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

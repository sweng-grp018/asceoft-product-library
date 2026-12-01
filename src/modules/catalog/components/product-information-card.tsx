"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { CheckIcon, Pencil } from "lucide-react";
import type { Product } from "@/lib/api";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FieldError } from "@/components/ui/field";
import { StatusToast, type ToastMessage } from "@/components/ui/status-toast";
import {
  CatalogEditFields,
  DescriptionField,
} from "../features/list-products/list-products-form-fields";
import type { CatalogDraft } from "../features/list-products/list-products.types";
import { StatusPill } from "../features/list-products/status-pill";
import { saveCatalogProduct } from "../features/product-management/save-product";

function productDraft(product: Product): CatalogDraft {
  return {
    sku: product.sku,
    name: product.name,
    brand: product.brand ?? "",
    category: product.category ?? "Uncategorized",
    description: product.description ?? "",
    status: product.indexStatus,
  };
}

export function ProductInformationCard({
  product,
  canEdit,
}: {
  product: Product;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => productDraft(product));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);
  const editRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing)
      formRef.current
        ?.querySelector<HTMLInputElement>('input[id$="-name"]')
        ?.focus();
    else if (wasEditing.current) editRef.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  function update<K extends keyof CatalogDraft>(
    key: K,
    value: CatalogDraft[K],
  ) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    startTransition(async () => {
      try {
        const result = await saveCatalogProduct(draft, product.id);
        if (result.error) {
          setError(result.error);
          return;
        }
        setToast({ message: `${draft.name} saved.`, tone: "success" });
        setEditing(false);
        router.refresh();
      } catch {
        setError("We could not save your changes. Please try again.");
      }
    });
  }

  const photoMetadata = (
    <>
      <div>
        <dt className="mb-1 text-sm leading-5 font-semibold text-ink-muted">
          Photo search status
        </dt>
        <dd>
          <StatusPill status={product.indexStatus} />
        </dd>
      </div>
      <div>
        <dt className="text-sm leading-5 font-semibold text-ink-muted">
          Saved photos
        </dt>
        <dd className="mt-1">{product.images.length}</dd>
      </div>
    </>
  );

  return (
    <>
      <Card
        role="region"
        aria-label="Product details"
        data-editing={editing}
        className="outline-2 outline-transparent transition-[outline-color] duration-150 data-[editing=true]:outline-brand motion-reduce:transition-none"
      >
        <CardHeader>
          <CardTitle>Product details</CardTitle>
          {canEdit && !editing && (
            <CardAction>
              <Button
                ref={editRef}
                type="button"
                variant="brand"
                size="xl"
                onClick={() => {
                  setDraft(productDraft(product));
                  setError("");
                  setEditing(true);
                }}
              >
                <Pencil data-icon="inline-start" />
                Edit product
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="break-words text-3xl leading-tight font-semibold tracking-tight text-brand-ink sm:text-4xl">
              {product.name}
            </h1>
            <p className="text-base leading-snug font-medium text-ink-muted">
              {product.brand || "No brand"}
            </p>
          </div>
          {editing ? (
            <form
              ref={formRef}
              onSubmit={submit}
              className="flex flex-col gap-4"
              aria-label="Edit product"
            >
              <p className="text-sm text-ink-muted">
                * Name and brand are required
              </p>
              <fieldset
                disabled={pending}
                className="flex min-w-0 flex-col gap-4 [&_input]:text-base [&_label]:text-sm [&_label]:tracking-normal [&_label]:normal-case [&_textarea]:text-base"
              >
                <CatalogEditFields
                  idPrefix="inline-product"
                  draft={draft}
                  onChange={update}
                  showDescription={false}
                />
                <dl className="grid grid-cols-2 gap-4 text-base leading-6 font-medium">
                  {photoMetadata}
                </dl>
                <div className="min-w-0 border-t border-line-subtle pt-4 [overflow-wrap:anywhere]">
                  <DescriptionField
                    idPrefix="inline-product"
                    value={draft.description}
                    onChange={(value) => update("description", value)}
                  />
                </div>
              </fieldset>
              <FieldError>{error}</FieldError>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="xl"
                  disabled={pending}
                  onClick={() => {
                    setDraft(productDraft(product));
                    setError("");
                    setEditing(false);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="brand"
                  size="xl"
                  disabled={pending}
                >
                  <CheckIcon data-icon="inline-start" />
                  {pending ? "Saving…" : "Save changes"}
                </Button>
              </div>
            </form>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-base leading-6 font-medium lg:grid-cols-4">
                <div>
                  <dt className="text-sm leading-5 font-semibold text-ink-muted">
                    Product code
                  </dt>
                  <dd className="mt-1 break-words font-mono text-brand-ink">
                    {product.sku}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm leading-5 font-semibold text-ink-muted">
                    Category
                  </dt>
                  <dd className="mt-1">
                    {product.category || "Uncategorized"}
                  </dd>
                </div>
                {photoMetadata}
              </dl>
              {product.indexError && (
                <p role="alert" className="text-sm text-destructive">
                  The photos could not be prepared. Check the photos and try
                  again.
                </p>
              )}
              <div className="flex min-w-0 flex-col gap-2 border-t border-line-subtle pt-4">
                <p className="text-sm leading-5 font-semibold text-ink-muted">
                  Description
                </p>
                <p className="whitespace-pre-wrap text-base leading-relaxed text-ink-muted [overflow-wrap:anywhere]">
                  {product.description || "No description added yet."}
                </p>
              </div>
            </>
          )}
        </CardContent>
      </Card>
      <StatusToast toast={toast} onDismiss={dismissToast} />
    </>
  );
}

"use client";

import { useCallback, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeading } from "@/components/layout/page-heading";
import { StatusToast, type ToastMessage } from "@/components/ui/status-toast";
import { ListProductsCardList } from "./list-products-card-list";
import { ListProductsDeleteDialog } from "./list-products-delete-dialog";
import { ListProductsEditorSheet } from "./list-products-editor-sheet";
import { ListProductsPagination } from "./list-products-pagination";
import { ListProductsTable } from "./list-products-table";
import { ListProductsToolbar } from "./list-products-toolbar";
import type { CatalogDraft, CatalogEditor, CatalogRow } from "./list-products.types";
import {
  previewCatalogProductCode,
  saveCatalogProduct,
  removeCatalogProduct,
} from "../product-management/save-product";
import { uploadPhoto } from "@/modules/repository/features/photo-upload/upload-photo";
import type { CatalogPhoto } from "./list-products.types";

export function ListProducts({
  canCreate,
  canEdit,
  canManageReferenceImages,
  initialRows,
  total,
  page,
  pageSize,
  initialQuery,
  initialCreate = false,
}: {
  canCreate: boolean;
  canEdit: boolean;
  canManageReferenceImages: boolean;
  initialRows: CatalogRow[];
  total: number;
  page: number;
  pageSize: number;
  initialQuery: string;
  initialCreate?: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [pending, startTransition] = useTransition();
  const visibleRows = initialRows;
  const [editor, setEditor] = useState<CatalogEditor | null>(() =>
    canCreate && initialCreate ? { mode: "create", row: null, session: 1 } : null,
  );
  const [deleteTarget, setDeleteTarget] = useState<CatalogRow | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const sessionRef = useRef(canCreate && initialCreate ? 1 : 0);

  function clearCreateParam() {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("new")) return;
    url.searchParams.delete("new");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  function openCreate() {
    if (pending) return;
    const session = ++sessionRef.current;
    startTransition(async () => {
      const { preview, error } = await previewCatalogProductCode();
      if (session !== sessionRef.current) return;
      if (!preview) {
        setToast({
          message: error ?? "We could not generate a product code. Try again.",
          tone: "danger",
        });
        return;
      }
      setEditor({ mode: "create", row: null, session, codePreview: preview });
    });
  }

  function openEdit(row: CatalogRow) {
    sessionRef.current += 1;
    setEditor({ mode: "edit", row, session: sessionRef.current });
  }

  const closeEditor = useCallback(() => {
    setEditor(null);
    clearCreateParam();
  }, []);
  const closeDelete = useCallback(() => setDeleteTarget(null), []);
  const dismissToast = useCallback(() => setToast(null), []);
  const clearSearch = useCallback(() => {
    setQuery("");
    router.push("/products");
  }, [router]);

  function updateProduct(id: string, draft: CatalogDraft) {
    if (pending) return;
    startTransition(async () => {
      const result = await saveCatalogProduct(draft, id);
      if (result.error) {
        setToast({ message: result.error, tone: "danger" });
        return;
      }
      setToast({ message: `${draft.name} saved.`, tone: "success" });
      setEditor(null);
      clearCreateParam();
      router.refresh();
    });
  }
  function createProduct(draft: CatalogDraft, photos: CatalogPhoto[]) {
    if (pending || editor?.mode !== "create") return;
    const { token } = editor.codePreview;
    startTransition(async () => {
      const result = await saveCatalogProduct(draft, undefined, token);
      if (!result.product) {
        setToast({ message: result.error ?? "We could not save this product.", tone: "danger" });
        return;
      }
      setEditor(null);
      clearCreateParam();
      try {
        for (const photo of photos) await uploadPhoto(photo.file, result.product.id);
        setToast({ message: `${draft.name} saved.`, tone: "success" });
      } catch {
        setToast({
          message:
            "Product saved, but some photos could not be saved. Open the product to add them again.",
          tone: "danger",
        });
      }
      router.refresh();
    });
  }
  function confirmDelete() {
    if (!deleteTarget || pending) return;
    startTransition(async () => {
      const result = await removeCatalogProduct(deleteTarget.id);
      if (result.error) {
        setToast({ message: result.error, tone: "danger" });
        return;
      }
      setToast({ message: `${deleteTarget.name} removed.`, tone: "success" });
      setDeleteTarget(null);
      router.refresh();
    });
  }
  function search() {
    router.push(`/products?q=${encodeURIComponent(query.trim())}`);
  }
  function openProductPage() {
    if (editor?.mode !== "edit") return;
    router.push(`/products/${editor.row.id}`);
    setEditor(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        title="Products"
        description="Find and manage products in your library."
        action={
          canCreate && (
            <Button type="button" variant="brand" size="xl" onClick={openCreate} disabled={pending}>
              <PlusIcon data-icon="inline-start" />
              Add product
            </Button>
          )
        }
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          search();
        }}
      >
        <ListProductsToolbar query={query} onQueryChange={setQuery} />
      </form>

      <div className="@container overflow-hidden rounded-xl bg-card shadow-sm ring-1 ring-line">
        <div className="@min-[54rem]:hidden">
          <ListProductsCardList
            rows={visibleRows}
            canEdit={canEdit}
            query={initialQuery}
            onEdit={openEdit}
            onDelete={setDeleteTarget}
            onClearSearch={clearSearch}
          />
        </div>

        <div className="hidden @min-[54rem]:block">
          <ListProductsTable
            rows={visibleRows}
            canEdit={canEdit}
            query={initialQuery}
            onEdit={openEdit}
            onDelete={setDeleteTarget}
            onClearSearch={clearSearch}
          />
        </div>

        <ListProductsPagination
          shownCount={visibleRows.length}
          total={total}
          page={page}
          pageCount={Math.max(1, Math.ceil(total / pageSize))}
          pageSize={pageSize}
          onPage={(next) =>
            router.push(`/products?q=${encodeURIComponent(initialQuery)}&page=${next}`)
          }
        />
      </div>

      <ListProductsEditorSheet
        pending={pending}
        editor={editor}
        canManageReferenceImages={canManageReferenceImages}
        onClose={closeEditor}
        onUpdate={updateProduct}
        onCreate={createProduct}
        onOpenProductPage={openProductPage}
      />
      <ListProductsDeleteDialog
        pending={pending}
        target={deleteTarget}
        onClose={closeDelete}
        onConfirm={confirmDelete}
      />
      <StatusToast toast={toast} onDismiss={dismissToast} raised={editor !== null} />
    </div>
  );
}

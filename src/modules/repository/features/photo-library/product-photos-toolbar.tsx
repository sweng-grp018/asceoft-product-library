"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { SearchIcon, XIcon } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { photoLibraryHref, type ProductPhotoStatus } from "./photo-library-location";

type ProductPhotosToolbarProps = {
  initialQuery: string;
  status: ProductPhotoStatus;
};

export function ProductPhotosToolbar({ initialQuery, status }: ProductPhotosToolbarProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);

  function applyFilters(nextQuery: string, nextStatus: ProductPhotoStatus) {
    router.push(
      photoLibraryHref("products", {
        q: nextQuery.trim(),
        status: nextStatus,
        page: 1,
      }),
    );
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyFilters(query, status);
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-line sm:flex-row sm:items-center sm:justify-between"
    >
      <InputGroup className="h-11 max-w-xl rounded-lg border-line bg-page">
        <InputGroupAddon>
          <SearchIcon aria-hidden />
        </InputGroupAddon>

        <InputGroupInput
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by product code, name, or brand..."
          aria-label="Search product photos by code, name, or brand"
          maxLength={150}
          className="text-sm"
        />

        <InputGroupAddon align="inline-end">
          {query && (
            <InputGroupButton
              type="button"
              size="icon-xs"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                if (initialQuery) applyFilters("", status);
              }}
            >
              <XIcon aria-hidden />
            </InputGroupButton>
          )}
          <InputGroupButton type="submit" variant="outline" size="sm">
            Search
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>

      <div className="flex items-center gap-2">
        <label htmlFor="product-photos-status" className="shrink-0 text-sm text-ink-muted">
          Status
        </label>
        <NativeSelect
          id="product-photos-status"
          aria-label="Filter by photo search status"
          value={status}
          className="rounded-lg bg-page"
          onChange={(event) => applyFilters(query, event.currentTarget.value as ProductPhotoStatus)}
        >
          <NativeSelectOption value="all">All products</NativeSelectOption>
          <NativeSelectOption value="ready">Ready for search</NativeSelectOption>
          <NativeSelectOption value="not-ready">Not ready yet</NativeSelectOption>
        </NativeSelect>
      </div>
    </form>
  );
}

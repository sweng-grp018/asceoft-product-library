"use client";
import Link from "next/link";
import Image from "next/image";
import { useContext, useState } from "react";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { productSorts, type ProductSort } from "@/api/modules/catalog/product-sort";
import {
  ArrowRight,
  ImageIcon,
  LayoutDashboard,
  LogIn,
  Package,
  Search,
  UserRound,
  X,
} from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group";
import { Field, FieldLabel } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SectionTab, SectionTabsList } from "@/components/layout/section-tabs";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { ImageSearchForm } from "@/modules/search/features/image-search/image-search-form";
import { defaultHomePath } from "@/modules/auth/permissions";
import type { CatalogRow } from "../list-products/list-products.types";
import { BrowseSearchSessionContext } from "./browse-search-session";
import { PageLoading } from "@/components/layout/page-loading";

function CatalogThumbnail({ url, name }: { url: string | null; name: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <div className="relative mb-4 flex h-28 items-center justify-center overflow-hidden rounded-xl bg-brand-tint">
      {url && failedUrl !== url ? (
        <Image
          src={url}
          alt={name}
          fill
          unoptimized
          className="object-contain p-3"
          onError={() => setFailedUrl(url)}
        />
      ) : (
        <Package className="size-12 text-brand/35" strokeWidth={1.2} aria-hidden />
      )}
    </div>
  );
}

type PublicCatalogProps = {
  initialQuery: string;
  sort: ProductSort;
  initialMode: "name" | "image";
  imageSearchEnabled: boolean;
  rows: (CatalogRow & { imageUrl: string | null })[];
  total: number;
  page: number;
  pageSize: number;
  account?: { name: string; role: string } | null;
};

const sortLabels: Record<ProductSort, string> = {
  newest: "Newest first",
  oldest: "Oldest first",
  "name-asc": "Name A to Z",
  "name-desc": "Name Z to A",
};

export function PublicCatalog(props: PublicCatalogProps) {
  const { visit, resetFilters } = useContext(BrowseSearchSessionContext);
  const staleFilter = resetFilters && (Boolean(props.initialQuery) || props.page > 1);

  if (staleFilter) return <PageLoading />;
  return <CatalogContent key={visit} {...props} />;
}

function CatalogContent({
  initialQuery,
  initialMode,
  imageSearchEnabled,
  rows,
  total,
  page,
  pageSize,
  sort,
  account,
}: PublicCatalogProps) {
  const [query, setQuery] = useState(initialQuery);
  const products = rows;
  const AccountIcon = !account ? LogIn : account.role === "PUBLIC" ? UserRound : LayoutDashboard;
  function catalogUrl(q: string, page: number) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (sort !== "newest") params.set("sort", sort);
    if (page > 1) params.set("page", String(page));
    return params.size ? `/search?${params}` : "/search";
  }
  return (
    <main className="min-h-dvh bg-page">
      <header className="border-b border-line bg-background">
        <div className="viewport-gutter viewport-top mx-auto flex max-w-6xl items-center justify-between gap-2 pb-5 max-[380px]:flex-wrap sm:gap-4">
          <Brand href="/search" />
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <Button asChild variant="outline" size="xl" className="max-sm:px-2">
              <Link
                href={
                  account
                    ? account.role === "PUBLIC"
                      ? "/account"
                      : defaultHomePath(account.role)
                    : "/sign-in"
                }
              >
                <AccountIcon data-icon="inline-start" aria-hidden />
                {account ? (account.role === "PUBLIC" ? "Profile" : "Open workspace") : "Sign in"}
              </Link>
            </Button>
          </div>
        </div>
      </header>
      <section className="viewport-gutter viewport-bottom mx-auto flex max-w-6xl flex-col gap-7 pt-10 sm:py-14">
        <div className="flex max-w-2xl flex-col gap-4">
          <Badge variant="secondary" className="w-fit">
            Public catalog
          </Badge>
          <h1 className="text-4xl font-semibold tracking-tight text-brand-ink sm:text-5xl">
            Browse products
          </h1>
          <p className="max-w-lg text-sm leading-relaxed text-ink-muted sm:text-base">
            Find products by name, brand, product code, or photo.
          </p>
        </div>
        <Tabs defaultValue={initialMode} className="gap-5">
          <SectionTabsList aria-label="Search method">
            <SectionTab value="name">
              <Search aria-hidden />
              Search by name
            </SectionTab>
            <SectionTab value="image">
              <ImageIcon aria-hidden />
              Search by image
            </SectionTab>
          </SectionTabsList>
          <TabsContent
            value="name"
            forceMount
            className="flex flex-col gap-6 data-[state=inactive]:hidden"
          >
            <form id="catalog-search" action="/search" className="flex max-w-2xl items-end gap-3">
              <Field className="min-w-0 max-w-2xl">
                <FieldLabel htmlFor="public-search" className="sr-only">
                  Find products
                </FieldLabel>
                <InputGroup className="h-12 bg-background">
                  <InputGroupAddon>
                    <Search aria-hidden />
                  </InputGroupAddon>
                  <InputGroupInput
                    id="public-search"
                    name="q"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Name, brand, or code"
                    maxLength={150}
                  />
                  {query && (
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-sm"
                        onClick={() => setQuery("")}
                        aria-label="Clear search"
                      >
                        <X />
                      </InputGroupButton>
                    </InputGroupAddon>
                  )}
                </InputGroup>
              </Field>
              <Button type="submit" variant="brand" size="xl">
                Search
              </Button>
            </form>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="text-sm text-ink-muted">
                {total} {total === 1 ? "product" : "products"}
                {initialQuery ? ` matching “${initialQuery}”` : " available"}
              </p>
              <div className="flex items-center gap-2">
                <label htmlFor="catalog-sort" className="text-sm text-ink-muted">
                  Sort by
                </label>
                <NativeSelect
                  id="catalog-sort"
                  name="sort"
                  form="catalog-search"
                  className="rounded-lg bg-background"
                  defaultValue={sort}
                  onChange={(event) => event.currentTarget.form?.requestSubmit()}
                >
                  {productSorts.map((value) => (
                    <NativeSelectOption key={value} value={value}>
                      {sortLabels[value]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <Card
                  key={product.id}
                  className="gap-4 border-line transition-shadow hover:shadow-md"
                >
                  <CardHeader>
                    <CatalogThumbnail url={product.imageUrl} name={product.name} />
                    <CardDescription>
                      {[product.brand, product.category].filter(Boolean).join(" · ")}
                    </CardDescription>
                    <CardTitle>
                      <Link
                        href={`/search/${product.id}`}
                        className="text-brand-ink hover:text-brand"
                      >
                        {product.name}
                      </Link>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="line-clamp-2 text-sm leading-relaxed text-ink-muted">
                      {product.description.trim() || "No description available."}
                    </p>
                  </CardContent>
                  <CardFooter className="mt-auto justify-between">
                    <span className="font-mono text-[11px] text-ink-muted">{product.sku}</span>
                    <Button variant="brand-ghost" asChild>
                      <Link href={`/search/${product.id}`}>
                        View details
                        <ArrowRight data-icon="inline-end" />
                      </Link>
                    </Button>
                  </CardFooter>
                </Card>
              ))}
            </div>
            {!products.length && (
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-background px-6 py-16 text-center">
                <Search className="size-8 text-ink-muted" aria-hidden />
                <h2 className="text-lg font-semibold text-brand-ink">No products found</h2>
                <p className="text-sm text-ink-muted">
                  Try a different name, brand, or product code.
                </p>
                <Button asChild variant="outline">
                  <Link href={catalogUrl("", 1)}>Clear search</Link>
                </Button>
              </div>
            )}
            <nav aria-label="Product pages" className="flex items-center justify-between gap-3">
              {page <= 1 ? (
                <Button variant="outline" disabled>
                  Previous
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link href={catalogUrl(initialQuery, page - 1)}>Previous</Link>
                </Button>
              )}
              <p className="text-xs text-ink-muted">
                Page {page} of {Math.max(1, Math.ceil(total / pageSize))}
              </p>
              {page * pageSize >= total ? (
                <Button variant="outline" disabled>
                  Next
                </Button>
              ) : (
                <Button asChild variant="outline">
                  <Link href={catalogUrl(initialQuery, page + 1)}>Next</Link>
                </Button>
              )}
            </nav>
          </TabsContent>
          <TabsContent value="image" forceMount className="data-[state=inactive]:hidden">
            <ImageSearchForm enabled={imageSearchEnabled} signedIn={Boolean(account)} />
          </TabsContent>
        </Tabs>
        <footer className="py-6 text-center text-xs text-ink-muted">
          You can browse products without signing in.
        </footer>
      </section>
    </main>
  );
}

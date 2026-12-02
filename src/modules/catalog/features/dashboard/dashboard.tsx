import Link from "next/link";
import { ArrowRight, Package, Plus, CheckCircle2, Clock3, ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableHeader,
  TableBody,
  TableHead,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import { StatusPill } from "../list-products/status-pill";
import { ListProductsThumbnail } from "../list-products/list-products-thumbnail";

import type { CatalogRow } from "../list-products/list-products.types";
export function DashboardView({
  rows,
  total,
  ready: indexed,
  name,
  canCreate,
}: {
  rows: CatalogRow[];
  total: number;
  ready: number;
  name: string;
  canCreate: boolean;
}) {
  const pending = total - indexed;
  const readyPercent = total ? Math.round((indexed / total) * 100) : 0;
  const stats = [
    {
      label: "Products in your library",
      value: total,
      detail: "Saved products",
      icon: Package,
    },
    {
      label: "Ready for photo search",
      value: indexed,
      detail: "Products with prepared photos",
      icon: CheckCircle2,
    },
    {
      label: "Need attention",
      value: pending,
      detail: "Products not ready for photo search",
      icon: Clock3,
    },
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-lg font-semibold text-brand-ink">
          Welcome, {name.split(" ")[0] || "there"}.
        </p>
        {canCreate && (
          <Button asChild variant="outline" size="xl">
            <Link href="/products?new=1">
              <Plus data-icon="inline-start" />
              Add product
            </Link>
          </Button>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {stats.map(({ label, value, detail, icon: Icon }) => (
          <Card key={label} className="gap-3 border-line shadow-none">
            <CardHeader className="flex flex-row items-start justify-between">
              <CardTitle className="text-ink-muted">{label}</CardTitle>
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand-tint text-brand">
                <Icon className="size-4" aria-hidden />
              </span>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-semibold tracking-tight text-brand-ink">
                {value.toLocaleString()}
              </p>
              <CardDescription className="mt-2">{detail}</CardDescription>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[1fr_300px]">
        <Card className="gap-0 overflow-hidden border-line shadow-none">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 py-5">
            <div className="flex flex-col gap-1">
              <CardTitle>Library at a glance</CardTitle>
              <CardDescription>Your most recently added products.</CardDescription>
            </div>
            <Button asChild variant="brand-ghost">
              <Link href="/products">
                View products
                <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow className="bg-brand-tint/50">
                  <TableHead className="pl-6">Product</TableHead>
                  <TableHead>Product code</TableHead>
                  <TableHead className="pr-6">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.slice(0, 5).map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="max-w-72 py-4 pl-6">
                      <div className="flex items-center gap-3">
                        <ListProductsThumbnail imageUrl={row.imageUrl} category={row.category} />
                        <div className="min-w-0">
                          <Link
                            href={`/products/${row.id}`}
                            className="block truncate font-medium text-brand-ink hover:text-brand"
                          >
                            {row.name}
                          </Link>
                          <p className="truncate text-xs text-ink-muted">{row.brand}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-ink-muted">{row.sku}</TableCell>
                    <TableCell className="pr-6">
                      <StatusPill status={row.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {!total && (
              <p className="p-8 text-center text-sm text-ink-muted">
                Your library is empty. Add your first product to get started.
              </p>
            )}
          </CardContent>
          <CardFooter className="py-4 text-xs text-ink-muted">{total} saved products</CardFooter>
        </Card>
        <div className="flex flex-col gap-5">
          <Card className="border-line shadow-none">
            <CardHeader>
              <CardTitle>Photo search status</CardTitle>
              <CardDescription>How many products are ready to match.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-semibold text-brand-ink">{readyPercent}%</span>
                <span className="text-xs text-ink-muted">ready</span>
              </div>
              <Progress value={readyPercent} aria-label="Products ready for photo search" />
              <p className="text-xs leading-relaxed text-ink-muted">
                {indexed} of {total} products are ready for photo search. Add clear product photos
                to prepare the rest.
              </p>
            </CardContent>
            <CardFooter>
              <Button asChild variant="outline" className="w-full">
                <Link href="/repository?tab=products">
                  View product photos
                  <ArrowRight data-icon="inline-end" />
                </Link>
              </Button>
            </CardFooter>
          </Card>
          <Card className="border-line shadow-none">
            <CardHeader>
              <CardTitle>Keep your library growing</CardTitle>
              <CardDescription>
                Clear product photos help your team tell similar packs apart.
              </CardDescription>
            </CardHeader>
            <CardFooter>
              <Button asChild variant="brand-ghost">
                <Link href="/repository?tab=shelf">
                  <ImagePlus data-icon="inline-start" />
                  View shelf photos
                </Link>
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}

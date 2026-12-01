import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { allProducts } from "@/modules/catalog/server/products";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/modules/catalog/features/list-products/status-pill";
export async function ProductPhotos() {
  const products = await allProducts();
  const ready = products.filter((product) => product.indexStatus === "INDEXED").length;
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-ink-muted">
        {ready} of {products.length} products are ready for photo search.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((p) => (
          <Card key={p.id} className="border-line">
            <CardHeader>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-ink-muted">{p.sku}</span>
                <StatusPill status={p.indexStatus} />
              </div>
              <CardTitle>{p.name}</CardTitle>
              <CardDescription>{[p.brand, p.category].filter(Boolean).join(" · ")}</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-ink-muted">{p.images.length} saved photos</p>
            </CardContent>
            <CardFooter>
              <Button asChild variant="brand-ghost">
                <Link href={`/products/${p.id}?from=photos`}>
                  View product and photos
                  <ArrowRight data-icon="inline-end" aria-hidden />
                </Link>
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>
      {!products.length && (
        <p className="text-sm text-ink-muted">
          Add a product first, then save a clear photo of its pack.
        </p>
      )}
    </div>
  );
}

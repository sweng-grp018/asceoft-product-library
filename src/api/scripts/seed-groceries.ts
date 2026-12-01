import { db } from "../lib/db.js";
import { config } from "../lib/config.js";
import groceryProducts from "../../modules/catalog/grocery-products.json" with { type: "json" };

const target = new URL(config.DATABASE_URL);
console.log(`Seeding Philippine-market products in ${target.hostname}${target.pathname}`);
try {
  const { count } = await db.product.createMany({ data: groceryProducts, skipDuplicates: true });
  console.log(`Added ${count} products.`);
} finally {
  await db.$disconnect();
}

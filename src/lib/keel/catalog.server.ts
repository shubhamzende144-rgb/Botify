import { db, requireBot } from "./access.server";
import { AppError } from "./errors";
import { id } from "./ids";
import type { ProductCard } from "./types";
import { parseCatalogCsv, productFilters, type CatalogInput } from "./catalog";


export async function replaceCatalog(userId: string, botId: string, integrationId: string | null, products: CatalogInput[]) {
  const bot = await requireBot(userId, botId, true); const database = await db();
  if (!products.length) throw new AppError("No products were found");
  await database`delete from catalog_products where bot_id = ${bot.id} and integration_id is not distinct from ${integrationId}`;
  for (const product of products) await database`
    insert into catalog_products (id, organization_id, bot_id, integration_id, external_id, name, description, category, price, currency, image_url, product_url, variants, availability)
    values (${id("prd")}, ${bot.organizationId}, ${bot.id}, ${integrationId}, ${product.externalId.slice(0,160)}, ${product.name.slice(0,240)}, ${(product.description ?? "").slice(0,6000)}, ${(product.category ?? "").slice(0,160)}, ${product.price ?? null}, ${(product.currency ?? "").slice(0,12)}, ${product.imageUrl ?? null}, ${product.productUrl ?? null}, ${JSON.stringify(product.variants ?? [])}, ${(product.availability ?? "unknown").slice(0,80)})`;
  return { imported: products.length };
}

export async function importCatalogCsv(userId: string, botId: string, csv: string) { return replaceCatalog(userId, botId, null, parseCatalogCsv(csv)); }
export async function listCatalog(userId: string, botId: string): Promise<ProductCard[]> { const bot = await requireBot(userId, botId, false); return searchCatalog(bot.organizationId, bot.id, "", 24); }
export async function searchCatalog(orgId: string, botId: string, question: string, limit = 4): Promise<ProductCard[]> {
  const dbx = await db(); const filters=productFilters(question); const terms = [...filters.category,...filters.color,...filters.size,...filters.use];
  const rows = await dbx<{id:string;name:string;description:string;category:string;variants:string;price:string|null;currency:string;image_url:string|null;product_url:string|null;availability:string}>`
    select id,name,description,category,variants,price::text,currency,image_url,product_url,availability from catalog_products
    where organization_id=${orgId} and bot_id=${botId} order by updated_at desc limit 100`;
  if (!rows.length) return [];
  let matching = rows.filter(r => {
    const price = r.price === null ? null : Number(r.price);
    if (filters.maxBudget !== null && (price === null || price >= filters.maxBudget)) return false;
    if (filters.minBudget !== null && (price === null || price < filters.minBudget)) return false;
    if (!terms.length) return true;
    const text = `${r.name} ${r.description} ${r.category} ${r.variants}`.toLowerCase();
    return terms.some(term => text.includes(term));
  });
  if (terms.length && matching.length > 1) {
    matching.sort((a, b) => {
      const textA = `${a.name} ${a.description} ${a.category} ${a.variants}`.toLowerCase();
      const textB = `${b.name} ${b.description} ${b.category} ${b.variants}`.toLowerCase();
      const scoreA = terms.filter(t => textA.includes(t)).length;
      const scoreB = terms.filter(t => textB.includes(t)).length;
      return scoreB - scoreA;
    });
  }
  if (!matching.length && filters.maxBudget === null && filters.minBudget === null) {
    matching = rows;
  }
  return matching.slice(0, Math.min(8, Math.max(1, limit))).map((r) => ({ id:r.id,name:r.name,description:r.description.slice(0,240),price:r.price,currency:r.currency,imageUrl:r.image_url,productUrl:r.product_url,availability:r.availability }));
}

import { db, requireBot } from "./access.server";
import { AppError } from "./errors";
import { id } from "./ids";
import type { ProductCard } from "./types";
import { parseCatalogCsv, productFilters, type CatalogInput } from "./catalog";


export async function replaceCatalog(userId: string, botId: string, integrationId: string | null, products: CatalogInput[]) {
  const bot = await requireBot(userId, botId, true); const database = await db();
  if (!products.length) throw new AppError("No products were found");
  await database`delete from catalog_products where bot_id = ${bot.id} and integration_id is not distinct from ${integrationId}`;
  for (const product of products) {
    const prdId = id("prd");
    await database`
      insert into catalog_products (id, organization_id, bot_id, integration_id, external_id, name, description, category, vendor, tags, collections, metadata, price, currency, image_url, product_url, variants, availability)
      values (${prdId}, ${bot.organizationId}, ${bot.id}, ${integrationId}, ${product.externalId.slice(0,160)}, ${product.name.slice(0,240)}, ${(product.description ?? "").slice(0,6000)}, ${(product.category ?? "").slice(0,160)}, ${(product.vendor ?? "").slice(0,160)}, ${JSON.stringify(product.tags ?? [])}, ${JSON.stringify(product.collections ?? [])}, ${JSON.stringify(product.metadata ?? {})}, ${product.price ?? null}, ${(product.currency ?? "").slice(0,12)}, ${product.imageUrl ?? null}, ${product.productUrl ?? null}, ${JSON.stringify(product.variants ?? [])}, ${(product.availability ?? "unknown").slice(0,80)})`;
      
    if (product.structuredVariants && product.structuredVariants.length > 0) {
      for (const v of product.structuredVariants) {
        await database`
          insert into catalog_variants (id, product_id, external_id, title, sku, price, compare_at_price, currency, inventory_quantity, availability, size, color, options, image_url, product_url, metadata)
          values (${id("var")}, ${prdId}, ${v.externalId}, ${(v.title ?? "").slice(0,240)}, ${(v.sku ?? "").slice(0,160)}, ${v.price ?? null}, ${v.compareAtPrice ?? null}, ${(v.currency ?? "").slice(0,12)}, ${v.inventoryQuantity ?? 0}, ${(v.availability ?? "unknown").slice(0,80)}, ${(v.size ?? "").slice(0,80)}, ${(v.color ?? "").slice(0,80)}, ${JSON.stringify(v.options ?? {})}, ${v.imageUrl ?? null}, ${v.productUrl ?? null}, ${JSON.stringify(v.metadata ?? {})})
        `;
      }
    }
  }
  return { imported: products.length };
}

export async function importCatalogCsv(userId: string, botId: string, csv: string) { return replaceCatalog(userId, botId, null, parseCatalogCsv(csv)); }
export async function listCatalog(userId: string, botId: string): Promise<ProductCard[]> { const bot = await requireBot(userId, botId, false); return searchCatalog(bot.organizationId, bot.id, "", 24); }
export async function searchCatalog(orgId: string, botId: string, question: string, limit = 4, excludeIds: string[] = []): Promise<ProductCard[]> {
  const dbx = await db(); const filters=productFilters(question); const terms = [...filters.category,...filters.use];

  const params: unknown[] = [orgId, botId];
  let excludeClause = "";
  if (excludeIds.length > 0) {
    params.push(excludeIds);
    excludeClause = `and id != all($3)`;
  }

  // Query catalog_products — if vendor/tags columns are missing (pre-migration 0009),
  // fall back to a query without those columns so production doesn't 500.
  let productRows: {id:string;name:string;description:string;category:string;vendor:string;tags:string;price:string|null;currency:string;image_url:string|null;product_url:string|null;availability:string}[] = [];
  try {
    productRows = await dbx.query<{id:string;name:string;description:string;category:string;vendor:string;tags:string;price:string|null;currency:string;image_url:string|null;product_url:string|null;availability:string}>(`
      select id,name,description,category,vendor,tags,price::text,currency,image_url,product_url,availability from catalog_products
      where organization_id=$1 and bot_id=$2
      ${excludeClause}
    `, params);
  } catch {
    // vendor/tags columns not yet present (migration 0009 pending) — fall back
    productRows = await dbx.query<{id:string;name:string;description:string;category:string;vendor:string;tags:string;price:string|null;currency:string;image_url:string|null;product_url:string|null;availability:string}>(`
      select id,name,description,category,''::text as vendor,'[]'::text as tags,price::text,currency,image_url,product_url,availability from catalog_products
      where organization_id=$1 and bot_id=$2
      ${excludeClause}
    `, params);
  }

  if (!productRows.length) return [];

  // get all variants for these products — if catalog_variants doesn't exist yet
  // (migration 0009 pending) treat all products as having no structured variants.
  const productIds = productRows.map(r => r.id);
  let variantRows: {id:string;product_id:string;title:string;size:string;color:string;price:string|null;inventory_quantity:number}[] = [];
  if (productIds.length > 0) {
    try {
      variantRows = await dbx`
        select id, product_id, title, size, color, price::text, inventory_quantity
        from catalog_variants
        where product_id = any(${productIds})
      `;
    } catch {
      // catalog_variants table not yet present (migration 0009 pending) — skip variant filtering
      variantRows = [];
    }
  }
  
  // group variants by product
  const variantsByProduct = new Map<string, typeof variantRows>();
  for (const v of variantRows) {
    const arr = variantsByProduct.get(v.product_id) || [];
    arr.push(v);
    variantsByProduct.set(v.product_id, arr);
  }

  let matching = productRows.filter(r => {
    const productVariants = variantsByProduct.get(r.id) || [];
    
    // Check price constraints (min/max budget)
    let minPrice = r.price === null ? null : Number(r.price);
    if (productVariants.length > 0) {
      const vPrices = productVariants.map(v => v.price === null ? null : Number(v.price)).filter(p => p !== null) as number[];
      if (vPrices.length > 0) minPrice = Math.min(...vPrices);
    }
    if (filters.maxBudget !== null && (minPrice === null || minPrice >= filters.maxBudget)) return false;
    if (filters.minBudget !== null && (minPrice === null || minPrice < filters.minBudget)) return false;
    
    // Check sizes and colors against actual variants (only when variants are loaded)
    if (variantRows.length > 0) {
      if (filters.size.length > 0) {
        const hasSize = filters.size.some(size => productVariants.some(v => v.size.toLowerCase().includes(size)));
        if (!hasSize) return false;
      }
      if (filters.color.length > 0) {
        const hasColor = filters.color.some(color => productVariants.some(v => v.color.toLowerCase().includes(color)));
        if (!hasColor) return false;
      }
    }

    if (!terms.length) return true;
    
    // Match terms
    const text = `${r.name} ${r.description} ${r.category} ${r.tags} ${r.vendor}`.toLowerCase();
    return terms.some(term => text.includes(term));
  });

  if (terms.length && matching.length > 1) {
    matching.sort((a, b) => {
      const textA = `${a.name} ${a.category} ${a.tags} ${a.vendor}`.toLowerCase();
      const textB = `${b.name} ${b.category} ${b.tags} ${b.vendor}`.toLowerCase();
      
      let scoreA = 0;
      let scoreB = 0;
      
      // exact match gets high score
      terms.forEach(t => {
        if (textA.includes(t)) scoreA += 1;
        if (a.name.toLowerCase().includes(t)) scoreA += 5;
        if (a.category.toLowerCase().includes(t)) scoreA += 2;
        
        if (textB.includes(t)) scoreB += 1;
        if (b.name.toLowerCase().includes(t)) scoreB += 5;
        if (b.category.toLowerCase().includes(t)) scoreB += 2;
      });

      return scoreB - scoreA;
    });
  }

  if (!matching.length && filters.maxBudget === null && filters.minBudget === null && filters.size.length === 0 && filters.color.length === 0) {
    matching = productRows;
  }

  return matching.slice(0, Math.min(8, Math.max(1, limit))).map((r) => ({ id:r.id,name:r.name,description:r.description.slice(0,240),price:r.price,currency:r.currency,imageUrl:r.image_url,productUrl:r.product_url,availability:r.availability }));
}

import assert from "node:assert/strict";
import test from "node:test";
import { parseCatalogCsv, productFilters } from "./catalog.ts";

test("CSV catalog parser preserves real fields and rejects unsafe URLs", () => {
  const products = parseCatalogCsv('id,name,description,category,price,currency,image_url,product_url,variants,availability\nshirt-1,Blue Shirt,Soft cotton,shirts,29.99,USD,https://cdn.example/shirt.jpg,https://shop.example/shirt,"M|Blue",in_stock');
  assert.equal(products.length, 1);
  assert.equal(products[0]?.name, "Blue Shirt");
  assert.equal(products[0]?.price, 29.99);
  assert.equal(products[0]?.productUrl, "https://shop.example/shirt");
  assert.deepEqual(products[0]?.variants, ["M", "Blue"]);
  const invalid = parseCatalogCsv("name,product_url\nUnsafe,javascript:alert(1)");
  assert.equal(invalid[0]?.productUrl, null);
});

test("CSV catalog parser accepts quoted fields", () => {
  const products = parseCatalogCsv('name,description,price\n"Travel Bag","Fits a 14-inch laptop, with pockets",89');
  assert.equal(products[0]?.description, "Fits a 14-inch laptop, with pockets");
});

test("recommendation filters extract a budget and product attributes without inventing values", () => {
  const filters = productFilters("Suggest a blue laptop for coding under ₹50,000");
  assert.equal(filters.maxBudget, 50000);
  assert.equal(filters.minBudget, null);
  assert.deepEqual(filters.color, ["blue"]);
  assert.ok(filters.use.includes("coding"));
  assert.ok(filters.category.includes("laptop"));
  assert.equal(filters.category.includes("50000"), false);
});

test("recommendation filters ignore common question words like what, have, sell, show", () => {
  const filters = productFilters("What products do you sell or have in store");
  assert.equal(filters.category.includes("what"), false);
  assert.equal(filters.category.includes("have"), false);
  assert.equal(filters.category.includes("sell"), false);
  assert.equal(filters.category.includes("store"), false);
});

test("recommendation filters understand various price formats", () => {
  assert.equal(productFilters("give product under 600").maxBudget, 600);
  assert.equal(productFilters("under $600").maxBudget, 600);
  assert.equal(productFilters("below 600 dollars").maxBudget, 600);
  assert.equal(productFilters("under 600 $").maxBudget, 600);
  assert.equal(productFilters("under $600.50").maxBudget, 600.50);
  assert.equal(productFilters("less than ₹1,200").maxBudget, 1200);
  
  const between = productFilters("between $100 and $500");
  assert.equal(between.minBudget, 100);
  assert.equal(between.maxBudget, 500);
});

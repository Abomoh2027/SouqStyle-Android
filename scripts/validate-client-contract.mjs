import fs from "node:fs";
import assert from "node:assert/strict";

const source = fs.readFileSync("www/app.js", "utf8");
const apiSource = fs.readFileSync("supabase/functions/anqah-api/routes_public.ts", "utf8");
const coreSource = fs.readFileSync("supabase/functions/anqah-api/core.ts", "utf8");

assert.match(source, /data-modal-backdrop/);
assert.match(source, /backdrop && origin === backdrop/, "Only a direct backdrop tap may close a dialog");
assert.doesNotMatch(source, /class="modal-backdrop" data-action="close-modal"/, "Dialog backdrop must not be a delegated close action");
assert.match(source, /id="login-form"/);
assert.match(source, /id="signup-form"/);
assert.match(source, /data-form-feedback/, "Auth errors must remain inside the active dialog");
assert.match(source, /name="confirmPassword"/, "Signup must confirm the new password");
assert.match(source, /name="phone".*required/, "Signup must require a contact phone number");
assert.match(source, /password !== confirmPassword/, "Signup must reject mismatched passwords");
assert.match(source, /phoneDigits.length < 8/, "Signup must validate the international phone number");
assert.match(source, /furnishings/);
assert.match(source, /home-kitchen/);
assert.match(source, /PRODUCT_SUBCATEGORIES/, "Seller product form must offer subcategory choices");
assert.match(source, /data-action="subcategory"/, "Customers must be able to select a catalog subcategory");
assert.match(source, /id="catalog-sort"/, "Customers must be able to sort catalogue products");
assert.match(source, /sortBy: "newest"/, "Catalogue sorting must default to newest products");
assert.match(source, /"price-low":[\s\S]*?"price-high":[\s\S]*?rating:[\s\S]*?popular:/, "Catalogue sorting must support price, rating and popularity");
assert.match(source, /select\.id === "catalog-sort"[\s\S]*?state\.sortBy = select\.value/, "Changing sort selection must update the rendered product order");
assert.match(source, /p\.categorySlug === state\.subcategory/, "Catalog subcategory filtering must use the existing category slug");
assert.match(source, /state\.subcategory = ""/, "Changing the main category must reset the selected subcategory");
assert.match(source, /product-subcategory/, "Seller must be able to select a detailed product category");
assert.match(source, /travel-bags/, "Bag subcategories must include travel bags");
assert.match(source, /kitchen-tools/, "Home subcategories must include kitchen tools");
assert.match(source, /bedding/, "Furnishing subcategories must include bedding");
assert.match(source, /function renderAddressBook/);
assert.match(source, /\/api\/addresses/, "Saved addresses must load from the protected API");
assert.match(source, /checkout-saved-address/, "Checkout must allow a saved delivery address");
assert.match(source, /query\.set\("q", state\.search\.trim\(\)/, "Global search must send the search term to the backend");
assert.match(apiSource, /url\.searchParams\.get\("q"\)/, "The catalogue API must accept server-side search terms");
assert.match(source, /query\.set\("subcategory", state\.subcategory\)/, "The client must send subcategory selection to the catalogue API");
assert.match(apiSource, /url\.searchParams\.get\("subcategory"\)/, "The catalogue API must accept exact subcategory filters");
assert.match(apiSource, /eq\(s\.products\.categoryId, subcategory\.id\)/, "The catalogue API must filter by the selected category ID");
assert.match(source, /action === "subcategory"[\s\S]*?await loadProducts\(\)/, "Changing a subcategory must reload the filtered catalogue");
assert.match(apiSource, /ilike\(s\.products\.nameAr/, "The catalogue API must search product names in the database");
assert.match(apiSource, /ilike\(s\.products\.descriptionAr/, "The catalogue API must search Arabic product descriptions in the database");
assert.match(apiSource, /ilike\(s\.products\.nameEn/, "The catalogue API must search English product names in the database");
assert.match(apiSource, /ilike\(s\.products\.descriptionEn/, "The catalogue API must search English product descriptions in the database");
assert.match(coreSource, /nameEn:\s*p\.nameEn/, "The API mapper must pass English product names to client-side matching");
assert.match(coreSource, /descriptionEn:\s*p\.descriptionEn/, "The API mapper must pass English product descriptions to client-side matching");
assert.match(source, /p\.nameEn/, "The client must retain English product matches");
assert.match(source, /state.addresses = \[\]/, "Saved addresses must be cleared on session changes");

const categoryInsert = apiSource.match(/db\.insert\(s\.categories\)\.values\(\{([\s\S]*?)\}\)/);
assert.ok(categoryInsert, "API must retain safe category creation for new slugs");
assert.match(categoryInsert[1], /\bname:\s*categoryName/, "Category creation must satisfy categories.name NOT NULL");
assert.match(categoryInsert[1], /\bnameAr:\s*categoryName/, "Category creation must preserve the Arabic label");
assert.match(apiSource, /home_furnishings/);
assert.match(apiSource, /home_essentials/);
assert.match(apiSource, /luggage|suitcase/, "API must recognize travel bag product subcategories");
const addressLocks = apiSource.match(/pg_advisory_xact_lock/g) || [];
const addressLocksWithBigint = apiSource.match(/hashtext\(\$\{user\.id\}::text\)::bigint/g) || [];
assert.equal(addressLocks.length, 3, "The three address-book writes must use a per-user transaction lock");
assert.equal(addressLocksWithBigint.length, 3, "Every address-book lock must use the bigint advisory-lock overload");
assert.match(apiSource, /defaultId = otherDefault\\?\\.id \\|\\| newestOther\\?\\.id \\|\\| id/,
  "Editing non-default addresses must preserve or restore one default");
assert.match(apiSource, /if \\(existing\\.isDefault \\|\\| !defaultId\\) defaultId = remaining\\[0\\]\\?\\.id \\|\\| null/,
  "Deleting an address must preserve or promote a default when addresses remain");

console.log("Authentication, catalog, and address-book contract checks passed.");

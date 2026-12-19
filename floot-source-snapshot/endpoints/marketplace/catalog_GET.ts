import { db } from "../../helpers/db";
import { OutputType } from "./catalog_GET.schema";
import superjson from "superjson";

export async function handle() {
  try {
    const [categories, rows] = await Promise.all([
      db
        .selectFrom("categories")
        .select(["id", "nameAr", "nameEn", "slug", "imageUrl"])
        .where("isActive", "=", true)
        .orderBy("sortOrder", "asc")
        .execute(),
      db
        .selectFrom("products")
        .innerJoin("sellerStores", "products.storeId", "sellerStores.id")
        .leftJoin("categories", "products.categoryId", "categories.id")
        .select([
          "products.id as id",
          "products.storeId as storeId",
          "products.titleAr as titleAr",
          "products.titleEn as titleEn",
          "products.descriptionAr as descriptionAr",
          "products.descriptionEn as descriptionEn",
          "products.brand as brand",
          "products.featured as featured",
          "products.price as price",
          "products.compareAtPrice as compareAtPrice",
          "categories.slug as categorySlug",
          "categories.nameAr as categoryNameAr",
          "sellerStores.nameAr as storeNameAr",
          "sellerStores.nameEn as storeNameEn",
        ])
        .where("products.status", "=", "active")
        .where("sellerStores.status", "=", "active")
        .orderBy("products.createdAt", "desc")
        .limit(100)
        .execute(),
    ]);

    const productIds = rows.map((row) => row.id);
    const [images, variants, ratings, offerRows] = productIds.length
      ? await Promise.all([
          db.selectFrom("productImages").select(["productId", "imageUrl", "sortOrder"]).where("productId", "in", productIds).orderBy("sortOrder", "asc").execute(),
          db.selectFrom("productVariants").select(["id", "productId", "sizeLabel", "colorLabel", "colorHex", "stockQuantity", "isActive"]).where("productId", "in", productIds).where("isActive", "=", true).execute(),
          db.selectFrom("reviews").select((eb) => ["productId", eb.fn.avg<number>("rating").as("averageRating"), eb.fn.count<number>("id").as("reviewCount")]).where("productId", "in", productIds).where("status", "=", "published").groupBy("productId").execute(),
          db.selectFrom("storeOffers").select(["productId", "offerPrice", "startsAt", "endsAt", "status"]).where("productId", "in", productIds).where("status", "=", "active").execute(),
        ])
      : [[], [], [], []];

    const now = new Date();
    const products: OutputType["products"] = rows.map((row) => {
      const productImages = images.filter((image) => image.productId === row.id);
      const productVariants = variants.filter((variant) => variant.productId === row.id);
      const rating = ratings.find((item) => item.productId === row.id)?.averageRating;
      const reviewCount = ratings.find((item) => item.productId === row.id)?.reviewCount;
      const activeOfferPrice = offerRows.filter((offer) => offer.productId === row.id && (!offer.startsAt || new Date(offer.startsAt) <= now) && (!offer.endsAt || new Date(offer.endsAt) > now))
        .map((offer) => Number(offer.offerPrice)).filter((price) => price > 0 && price < Number(row.price)).sort((a, b) => a - b)[0];
      const currentPrice = activeOfferPrice ?? Number(row.price);
      const originalPrice = Number(row.compareAtPrice ?? row.price);
      return {
        id: row.id,
        storeId: row.storeId,
        titleAr: row.titleAr,
        titleEn: row.titleEn,
        descriptionAr: row.descriptionAr,
        descriptionEn: row.descriptionEn,
        brand: row.brand,
        featured: Boolean(row.featured),
        category: row.categorySlug ?? "All",
        categoryAr: row.categoryNameAr ?? "متنوع",
        price: currentPrice,
        oldPrice: currentPrice < originalPrice ? originalPrice : null,
        rating: rating === undefined || rating === null ? 0 : Number(Number(rating).toFixed(1)),
        reviewCount: Number(reviewCount ?? 0),
        storeAr: row.storeNameAr,
        storeEn: row.storeNameEn,
        image: productImages[0]?.imageUrl ?? "",
        images: productImages.map((image) => image.imageUrl),
        stockUnits: productVariants.reduce((sum, variant) => sum + Number(variant.stockQuantity || 0), 0),
        sizes: [...new Set(productVariants.map((variant) => variant.sizeLabel).filter((value): value is string => Boolean(value)))],
        colors: productVariants.filter((variant) => variant.colorLabel).map((variant) => ({ label: variant.colorLabel as string, hex: variant.colorHex })),
        variants: productVariants.map((variant) => ({ id: variant.id, sizeLabel: variant.sizeLabel, colorLabel: variant.colorLabel, colorHex: variant.colorHex, stockQuantity: variant.stockQuantity })),
      };
    });

    return new Response(superjson.stringify({ categories, products } satisfies OutputType), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60, stale-while-revalidate=300" },
    });
  } catch (error) {
    console.error("Marketplace catalog error:", error);
    return new Response(superjson.stringify({ error: "Unable to load products right now" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
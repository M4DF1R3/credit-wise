/**
 * The fixed spending categories. Ids are stored in `transactions.category_id`
 * and must match the rows seeded in supabase/migrations/0003_transactions.sql.
 * Never rename an id. A new one needs a migration that inserts it into
 * public.categories (see 0008_clothes_category.sql); its place in this list is
 * its place in the category picker. One that goes away needs an entry in
 * MERGED_CATEGORIES and a migration (see 0010_merge_categories.sql).
 */
export const CATEGORIES = [
  { id: "groceries", name: "Groceries", hint: "supermarkets, grocery stores, bakeries, butchers" },
  { id: "dining", name: "Restaurants & cafés", hint: "restaurants, coffee shops, fast food, bars, food delivery" },
  { id: "transportation", name: "Gas & Transportation", hint: "public transit, taxis, ride-hailing, parking, tolls, car rental, car repair, gas stations, EV charging" },
  { id: "travel", name: "Travel", hint: "airlines, hotels, short-term rentals, travel agencies, trains, cruises" },
  { id: "shopping", name: "Shopping", hint: "department stores, electronics, online marketplaces, general merchandise, hardware, furniture, garden centres, liquor stores, gift shops, florists, charities" },
  { id: "clothes", name: "Clothes", hint: "clothing, shoes and accessories stores, fashion retailers" },
  { id: "entertainment", name: "Entertainment", hint: "movies, concerts, events, games, sports, hobbies, books" },
  { id: "subscriptions", name: "Subscriptions", hint: "streaming, software, apps, memberships billed regularly" },
  { id: "utilities", name: "Bills & utilities", hint: "phone, internet, electricity, gas heating, water" },
  { id: "health", name: "Health & pharmacy", hint: "pharmacies, doctors, dentists, clinics, optometrists, fitness and gyms" },
  { id: "personal_care", name: "Personal care", hint: "hair salons, spas, cosmetics" },
  { id: "education", name: "Education", hint: "tuition, courses, school supplies" },
  { id: "pets", name: "Pets", hint: "pet stores, veterinarians" },
  { id: "insurance", name: "Insurance", hint: "car, home, life, travel insurance" },
  { id: "government", name: "Government & taxes", hint: "taxes, licences, permits, government services, fines" },
  { id: "fees_interest", name: "Fees & interest", hint: "card fees, interest charges, bank fees" },
  { id: "other", name: "Other", hint: "anything that fits none of the above" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

/** Categories that no longer exist, and the one that took over their transactions. */
const MERGED_CATEGORIES: Readonly<Record<string, CategoryId>> = {
  gas: "transportation",
  home: "shopping",
  alcohol: "shopping",
  gifts_donations: "shopping",
};

export const CATEGORY_IDS: readonly CategoryId[] = CATEGORIES.map((c) => c.id);

const ids = new Set<string>(CATEGORY_IDS);
const names = new Map<string, string>(CATEGORIES.map((c) => [c.id, c.name]));

export function isCategoryId(value: unknown): value is CategoryId {
  return typeof value === "string" && ids.has(value);
}

/**
 * A category id as read from the database, with merged categories mapped to
 * their replacement, so saved rows are right even before the migration that
 * rewrites them has run. Null when there's none.
 */
export function savedCategory(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return Object.hasOwn(MERGED_CATEGORIES, value) ? MERGED_CATEGORIES[value] : value;
}

export function categoryName(id: string | null | undefined): string {
  return (id && names.get(id)) || "Uncategorized";
}

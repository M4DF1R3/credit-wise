/** Line icons, drawn inline so there's no icon library or extra request. Always decorative: pair with text or a label. */
const PATHS = {
  grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  swap: "M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4",
  chart: "M4 4v16h16M8 15l4-5 3 3 5-7",
  upload: "M12 16V4M7 9l5-5 5 5M4 16v4h16v-4",
  card: "M3 6h18v12H3zM3 10h18M7 15h4",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  panel: "M4 5h16v14H4zM9 5v14",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5",
  wallet: "M4 6h14v3M4 6v13h16V9H4M16 14h.01",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5",
  repeat: "M4 11V9a3 3 0 0 1 3-3h13M17 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H4M7 21l-3-3 3-3",
  trend: "M3 17l6-6 4 4 8-9M15 6h6v6",
  up: "M7 17L17 7M9 7h8v8",
  down: "M7 7l10 10M17 9v8H9",
  right: "M4 12h16M14 6l6 6-6 6",
  plus: "M12 5v14M5 12h14",
  spark: "M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z",
  lock: "M5 11h14v9H5zM8 11V8a4 4 0 0 1 8 0v3",
  signout: "M10 4H4v16h6M15 8l4 4-4 4M19 12H9",
  users: "M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM2 20c0-4 3-6 7-6s7 2 7 6M16 5a3.5 3.5 0 0 1 0 7M18 14c2.5.7 4 2.8 4 6",
  cart: "M3 4h3l2 11h10l3-8H7M9 19.5h.01M17 19.5h.01",
  cup: "M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 5h-2M8 3v2M12 3v2",
  car: "M3 16v-4l3-6h12l3 6v4zM3 12h18M6 16v3M18 16v3",
  fuel: "M4 20V4h9v16zM4 10h9M13 8h3l3 3v6a1.5 1.5 0 0 1-3 0v-4h-3",
  plane: "M3 11l18-7-7 17-3-7zM11 14l10-10",
  bag: "M5 8h14l1 12H4zM8 8V7a4 4 0 0 1 8 0v1",
  shirt: "M8 4L3 7l2 5 2-1v9h10v-9l2 1 2-5-5-3a4 4 0 0 1-8 0z",
  home: "M3 11l9-7 9 7M6 9v11h12V9M10 20v-6h4v6",
  ticket: "M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM14 7v10",
  bolt: "M13 3L5 14h6l-1 7 8-11h-6z",
  heart: "M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z",
  book: "M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v14",
  gift: "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C7 7 7 3 9.5 3S12 7 12 7s0-4 2.5-4S17 7 12 7",
  bank: "M3 9l9-5 9 5zM5 9v8M10 9v8M14 9v8M19 9v8M3 20h18",
  glass: "M7 3h10l-1 7a4 4 0 0 1-8 0zM12 14v6M8 20h8",
  moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19",
  chevronLeft: "M15 5l-7 7 7 7",
  chevronRight: "M9 5l7 7-7 7",
  dots: "M6 12h.01M12 12h.01M18 12h.01",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

const CATEGORY_ICONS: Record<string, IconName> = {
  groceries: "cart",
  dining: "cup",
  transportation: "car",
  gas: "fuel",
  travel: "plane",
  shopping: "bag",
  clothes: "shirt",
  home: "home",
  entertainment: "ticket",
  subscriptions: "repeat",
  utilities: "bolt",
  health: "heart",
  personal_care: "spark",
  education: "book",
  alcohol: "glass",
  pets: "heart",
  gifts_donations: "gift",
  insurance: "shield",
  government: "bank",
  fees_interest: "bank",
};

/** The icon for a transaction: its category's, or an arrow for card payments and cash back. */
export function transactionIcon(kind: string, categoryId: string | null): IconName {
  if (kind === "payment" || kind === "reward") return "down";
  return (categoryId && CATEGORY_ICONS[categoryId]) || "dots";
}

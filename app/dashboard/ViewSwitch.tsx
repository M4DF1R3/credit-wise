import Link from "next/link";

/** "Month | Year" switch at the top of the dashboard. Plain links, no client JS. */
export default function ViewSwitch({
  current,
  monthHref,
  yearHref,
}: {
  current: "month" | "year";
  monthHref: string;
  yearHref: string;
}) {
  return (
    <nav className="view-switch" aria-label="Dashboard view">
      <Link href={monthHref} aria-current={current === "month" ? "page" : undefined}>
        Month
      </Link>
      <Link href={yearHref} aria-current={current === "year" ? "page" : undefined}>
        Year
      </Link>
    </nav>
  );
}

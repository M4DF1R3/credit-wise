import { DashLink } from "./navigate";

/** "Month | Year" switch at the top of the dashboard. */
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
      <DashLink href={monthHref} aria-current={current === "month" ? "page" : undefined}>
        Month
      </DashLink>
      <DashLink href={yearHref} aria-current={current === "year" ? "page" : undefined}>
        Year
      </DashLink>
    </nav>
  );
}

import { Icon, type IconName } from "@/app/components/Icon";

export type Tone = "violet" | "cyan" | "amber" | "pink";

/** One number in the row of tiles at the top of the dashboard. */
export default function StatTile({
  tone,
  icon,
  label,
  value,
  change,
  children,
}: {
  tone: Tone;
  icon: IconName;
  label: string;
  value: string;
  /** Against another period. Up shows in pink and down in green, as for spending, unless `upIsGood`. */
  change?: { direction: "up" | "down"; text: string; upIsGood?: boolean };
  children: React.ReactNode;
}) {
  const good = change && (change.direction === "up") === Boolean(change.upIsGood);
  return (
    <div className={`kpi tint-${tone}`}>
      <p className="kpi-label">
        <span className={`tile-icon tone-${tone}`}>
          <Icon name={icon} />
        </span>
        {label}
      </p>
      <p className="kpi-value">{value}</p>
      <p className="kpi-note">
        {change && (
          <span className={`chip ${good ? "chip-down" : "chip-up"}`}>
            <Icon name={change.direction} size={12} /> {change.text}
          </span>
        )}
        <span>{children}</span>
      </p>
    </div>
  );
}

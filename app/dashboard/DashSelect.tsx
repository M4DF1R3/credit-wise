"use client";

import { useRouter } from "next/navigation";
import { navigateInPlace } from "./navigate";

/**
 * A dashboard dropdown (month, year or card). Picking an option goes to its
 * address. Works without JavaScript through the form's Show button, which keeps
 * the other query params in `params`.
 */
export default function DashSelect({
  label,
  name,
  value,
  options,
  params,
}: {
  label: string;
  name: "month" | "year" | "card";
  value: string;
  options: readonly { value: string; label: string; href: string }[];
  params: Readonly<Record<string, string>>;
}) {
  const router = useRouter();
  const id = `dash-${name}`;
  return (
    <form action="/dashboard" method="get" className="dash-filter">
      {Object.entries(params).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <label className="visually-hidden" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        name={name}
        className="field"
        value={value}
        onChange={(e) => {
          const href = options[e.target.selectedIndex].href;
          if (!navigateInPlace(href)) router.push(href);
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="secondary small">
          Show
        </button>
      </noscript>
    </form>
  );
}

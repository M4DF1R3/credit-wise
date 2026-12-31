import { describe, expect, it } from "vitest";
import { breadcrumbsFor, isActiveSection } from "./breadcrumbs";

describe("breadcrumbsFor", () => {
  it("starts signed-in trails at the dashboard", () => {
    expect(breadcrumbsFor("/cards", true)).toEqual([
      { label: "Dashboard", href: "/dashboard" },
      { label: "Your cards", href: "/cards" },
    ]);
    expect(breadcrumbsFor("/net-worth/3f1c2b4a", true)).toEqual([
      { label: "Dashboard", href: "/dashboard" },
      { label: "Net worth", href: "/net-worth" },
    ]);
  });

  it("starts signed-out trails at home", () => {
    expect(breadcrumbsFor("/upload", false)).toEqual([
      { label: "Home", href: "/" },
      { label: "Upload a statement", href: "/upload" },
    ]);
  });

  it("shows nothing on the root pages", () => {
    expect(breadcrumbsFor("/", false)).toEqual([]);
    expect(breadcrumbsFor("/", true)).toEqual([]);
    expect(breadcrumbsFor("/dashboard", true)).toEqual([]);
  });

  it("ignores trailing slashes and unknown sections", () => {
    expect(breadcrumbsFor("/admin/", true)).toHaveLength(2);
    expect(breadcrumbsFor("/somewhere", true)).toEqual([]);
  });
});

describe("isActiveSection", () => {
  it("matches the section and its sub-pages only", () => {
    expect(isActiveSection("/cards", "/cards")).toBe(true);
    expect(isActiveSection("/cards/new", "/cards")).toBe(true);
    expect(isActiveSection("/cardsx", "/cards")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { CATEGORY_IDS } from "./categories";
import { merchantKey } from "./merchant";
import { ruleCategory } from "./rules";

describe("ruleCategory", () => {
  it.each([
    ["TIM HORTONS #1234 TORONTO ON", "dining"],
    ["UBER* EATS 8005928996", "dining"],
    ["UBER *TRIP HELP.UBER.COM", "transportation"],
    ["PETRO-CANADA 98765", "transportation"],
    ["COSTCO GAS W1234", "transportation"],
    ["COSTCO WHOLESALE W1234", "groceries"],
    ["LOBLAWS #1234", "groceries"],
    ["NETFLIX.COM", "subscriptions"],
    ["AMZN Mktp CA*2K4XX1YZ3", "shopping"],
    ["SHOPPERS DRUG MART #1234", "health"],
    ["ROGERS ******1234", "utilities"],
    ["AIR CANADA 0141234567890", "travel"],
    ["LCBO/RAO #0123", "shopping"],
    ["SAQ 23045", "shopping"],
    ["HOME DEPOT #7001", "shopping"],
    ["CINEPLEX #1234", "entertainment"],
    ["OLD NAVY #4521", "clothes"],
    ["LULULEMON ATHLETICA TORONTO ON", "clothes"],
    ["H&M CA0123 VANCOUVER BC", "clothes"],
    ["WINNERS #212", "clothes"],
    ["BEST BUY #940", "shopping"],
  ])("%s → %s", (desc, category) => {
    expect(ruleCategory(merchantKey(desc))).toBe(category);
  });

  it("leaves unknown merchants for the next step", () => {
    expect(ruleCategory(merchantKey("SQ *JOES CORNER SHOP"))).toBeNull();
    expect(ruleCategory("")).toBeNull();
  });

  it("does not match words inside other words", () => {
    expect(ruleCategory("COFFEEHOUSE ROASTERS")).toBeNull();
    expect(ruleCategory("BELLWOODS")).toBeNull();
  });

  it("only returns known categories", () => {
    for (const desc of ["TIM HORTONS", "ESSO", "IKEA", "TELUS", "PETSMART"]) {
      expect(CATEGORY_IDS).toContain(ruleCategory(desc));
    }
  });
});

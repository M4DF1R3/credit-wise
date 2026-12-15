import { describe, expect, it } from "vitest";
import { dedupDescription, hasMerchantCategory, merchantKey, transactionKind } from "./merchant";

describe("merchantKey", () => {
  it.each([
    ["TIM HORTONS #1234 TORONTO ON", "TIM HORTONS TORONTO"],
    ["Tim Hortons #0456   Toronto ON", "TIM HORTONS TORONTO"],
    ["AMZN Mktp CA*2K4XX1YZ3", "AMZN MKTP CA"],
    ["PETRO-CANADA 98765", "PETRO CANADA"],
    ["Épicerie Côté Montréal QC", "EPICERIE COTE MONTREAL"],
    ["UBER* EATS 8005928996", "UBER EATS"],
    ["SHOPPERS DRUG MART #1234 M5V 2T6", "SHOPPERS DRUG MART"],
    ["McDonald's #40123", "MCDONALD'S"],
    ["123456", ""],
  ])("%s → %s", (input, expected) => {
    expect(merchantKey(input)).toBe(expected);
  });

  it("keeps a single word that looks like a province", () => {
    expect(merchantKey("ON")).toBe("ON");
  });
});

describe("dedupDescription", () => {
  it("keeps store numbers so two stores stay two transactions", () => {
    expect(dedupDescription("Tim Hortons  #12")).toBe("TIM HORTONS #12");
    expect(dedupDescription("TIM HORTONS #12")).not.toBe(dedupDescription("TIM HORTONS #13"));
  });
});

describe("transactionKind", () => {
  it.each([
    ["PAYMENT - THANK YOU", -500, "payment"],
    ["PAIEMENT - MERCI", -250.5, "payment"],
    ["AUTOMATIC PAYMENT", -100, "payment"],
    ["PAYMENT REFUND", -20, "refund"],
    ["AMAZON.CA RETURN", -39.99, "refund"],
    ["BEST BUY #123", -199.99, "refund"],
    ["CASH BACK REWARD", -25, "reward"],
    ["PURCHASE INTEREST", 12.34, "interest"],
    ["INTERETS SUR ACHATS", 5, "interest"],
    ["ANNUAL FEE", 120, "fee"],
    ["STARBUCKS COFFEE", 6.25, "purchase"],
    ["PAYMENT PROCESSING CO", 10, "purchase"],
  ] as const)("%s (%d) → %s", (desc, amount, kind) => {
    expect(transactionKind(desc, amount)).toBe(kind);
  });

  it("only purchases and refunds take a merchant category", () => {
    expect(hasMerchantCategory("purchase")).toBe(true);
    expect(hasMerchantCategory("refund")).toBe(true);
    expect(hasMerchantCategory("payment")).toBe(false);
    expect(hasMerchantCategory("reward")).toBe(false);
  });
});

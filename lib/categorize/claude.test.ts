import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { BATCH_SIZE, MAX_MERCHANTS_PER_UPLOAD, MODEL, buildRequest, categorizeWithClaude, parseResponse } from "./claude";

describe("buildRequest", () => {
  it("sends only the merchant names, numbered, to Claude Haiku with a JSON schema", () => {
    const req = buildRequest(["JOES SHOP", "MYSTERY CO"]);
    expect(req.model).toBe(MODEL);
    expect(req.model).toBe("claude-haiku-5-5");
    expect(req.output_config?.format?.type).toBe("json_schema");
    expect(req.messages).toHaveLength(1);
    expect(JSON.parse(req.messages[0].content as string)).toEqual({
      merchants: [
        { id: 0, merchant: "JOES SHOP" },
        { id: 1, merchant: "MYSTERY CO" },
      ],
    });
    // No sampling params or prefill, which current models reject.
    expect(req).not.toHaveProperty("temperature");
  });
});

describe("parseResponse", () => {
  const merchants = ["A CO", "B CO", "C CO"];
  it("maps ids back to merchants", () => {
    const out = parseResponse(
      JSON.stringify({ results: [{ id: 0, category: "health" }, { id: 2, category: "dining" }] }),
      merchants,
    );
    expect([...out]).toEqual([
      ["A CO", "health"],
      ["C CO", "dining"],
    ]);
  });
  it("drops unknown categories, bad ids and bad JSON", () => {
    expect(parseResponse("not json", merchants).size).toBe(0);
    expect(parseResponse("{}", merchants).size).toBe(0);
    const out = parseResponse(
      JSON.stringify({
        results: [
          { id: 0, category: "casino" },
          { id: 7, category: "health" },
          { id: -1, category: "health" },
          { id: 1.5, category: "health" },
          { id: "1", category: "health" },
          { id: 1, category: "travel" },
        ],
      }),
      merchants,
    );
    expect([...out]).toEqual([["B CO", "travel"]]);
  });
});

function fakeClient(reply: (merchants: string[]) => Partial<Anthropic.Message>) {
  const create = vi.fn(async (req: Anthropic.MessageCreateParamsNonStreaming) => {
    const { merchants } = JSON.parse(req.messages[0].content as string) as { merchants: { merchant: string }[] };
    return reply(merchants.map((m) => m.merchant)) as Anthropic.Message;
  });
  return { client: { messages: { create } } as unknown as Pick<Anthropic, "messages">, create };
}

describe("categorizeWithClaude", () => {
  it("batches merchants and caps how many are sent", async () => {
    const merchants = Array.from({ length: MAX_MERCHANTS_PER_UPLOAD + 10 }, (_, i) => `SHOP ${i}`);
    const { client, create } = fakeClient((batch) => ({
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify({ results: batch.map((_, id) => ({ id, category: "shopping" })) }),
          citations: null,
        },
      ],
    }));
    const out = await categorizeWithClaude(merchants, client);
    expect(create).toHaveBeenCalledTimes(Math.ceil(MAX_MERCHANTS_PER_UPLOAD / BATCH_SIZE));
    expect(out.size).toBe(MAX_MERCHANTS_PER_UPLOAD);
    expect(out.has(`SHOP ${MAX_MERCHANTS_PER_UPLOAD}`)).toBe(false);
  });

  it("skips a refused batch or a failed request instead of failing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const refused = fakeClient(() => ({ stop_reason: "refusal", content: [] }));
    expect((await categorizeWithClaude(["A CO"], refused.client)).size).toBe(0);

    const failing = {
      messages: {
        create: vi.fn(async () => {
          throw new Error("network down");
        }),
      },
    } as unknown as Pick<Anthropic, "messages">;
    expect((await categorizeWithClaude(["A CO"], failing)).size).toBe(0);
    // Merchant names never reach the logs.
    for (const call of [...warn.mock.calls, ...error.mock.calls]) expect(String(call)).not.toContain("A CO");
    warn.mockRestore();
    error.mockRestore();
  });
});

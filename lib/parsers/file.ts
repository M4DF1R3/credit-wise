import { decodeCsvBytes } from "./csv";

/** Statement CSVs are small; anything bigger is almost certainly the wrong file. */
const MAX_FILE_BYTES = 2 * 1024 * 1024;

/** Read a chosen CSV file as text, in this browser tab only. The file is never uploaded or stored. */
export async function readCsvFile(file: File): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const bad = (error: string) => ({ ok: false as const, error });
  if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
    return bad("That isn't a CSV file. Export your transactions as CSV from your bank's website.");
  }
  if (file.size === 0) return bad("That file is empty.");
  if (file.size > MAX_FILE_BYTES) return bad("That file is larger than 2 MB. Try exporting a shorter date range.");
  try {
    return { ok: true, text: decodeCsvBytes(new Uint8Array(await file.arrayBuffer())).text };
  } catch {
    return bad("We couldn't read that file.");
  }
}

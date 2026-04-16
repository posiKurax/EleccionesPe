import { promises as fs } from "node:fs";
import path from "node:path";

const HISTORY_DIR = process.env.ONPE_HISTORY_DIR
  ? path.resolve(process.env.ONPE_HISTORY_DIR)
  : path.join(process.cwd(), "data");
const HISTORY_FILE = path.join(HISTORY_DIR, "onpe-participantes-history.jsonl");

function parseLine(line) {
  if (!line) return null;

  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

export async function appendHistorySnapshot(snapshot) {
  await fs.mkdir(HISTORY_DIR, { recursive: true });
  await fs.appendFile(HISTORY_FILE, `${JSON.stringify(snapshot)}\n`, "utf8");
}

export async function readLatestHistorySnapshot() {
  try {
    const content = await fs.readFile(HISTORY_FILE, "utf8");
    const lines = content.split("\n").filter(Boolean);

    for (let index = lines.length - 1; index >= 0; index -= 1) {
      const parsed = parseLine(lines[index]);
      if (parsed) return parsed;
    }

    return null;
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}

export async function readHistorySnapshots(limit = 100) {
  try {
    const content = await fs.readFile(HISTORY_FILE, "utf8");
    const parsedEntries = content
      .split("\n")
      .filter(Boolean)
      .map(parseLine)
      .filter(Boolean);

    if (limit <= 0) return parsedEntries;
    return parsedEntries.slice(-limit);
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
}

export { HISTORY_FILE };
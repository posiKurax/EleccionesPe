import { readHistorySnapshots } from "../history-store";

function normalizeLimit(value) {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) return 100;
  if (parsed < 1) return 1;
  if (parsed > 2000) return 2000;
  return parsed;
}

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const limit = normalizeLimit(url.searchParams.get("limit"));
    const history = await readHistorySnapshots(limit);

    return Response.json({
      total: history.length,
      limit,
      data: history
    });
  } catch (error) {
    return Response.json(
      {
        error: "No se pudo leer el historial de consultas",
        details: error.message
      },
      { status: 500 }
    );
  }
}
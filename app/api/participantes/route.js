import { fetchOnpeSnapshot } from "../../lib/onpe";
import { appendHistorySnapshot, readHistorySnapshots, readLatestHistorySnapshot } from "./history-store";

function getSnapshotOnpeUpdatedAt(snapshot) {
  return snapshot?.totals?.data?.fechaActualizacion ?? null;
}

export async function GET() {
  try {
    const previousSnapshot = await readLatestHistorySnapshot();
    const snapshot = await fetchOnpeSnapshot();
    const previousOnpeUpdatedAt = getSnapshotOnpeUpdatedAt(previousSnapshot);
    const currentOnpeUpdatedAt = getSnapshotOnpeUpdatedAt(snapshot);

    if (!previousSnapshot || previousOnpeUpdatedAt !== currentOnpeUpdatedAt) {
      await appendHistorySnapshot(snapshot);
    }

    const historySnapshots = await readHistorySnapshots(120);

    return Response.json({
      source: snapshot.source,
      fetchedAt: snapshot.fetchedAt,
      data: snapshot.data,
      totals: snapshot.totals,
      previousData: previousSnapshot?.data ?? null,
      previousTotals: previousSnapshot?.totals ?? null,
      historyData: historySnapshots
    });
  } catch (error) {
    return Response.json(
      {
        error: error.message || "Fallo la consulta al endpoint de ONPE",
        details: error.details || error.message
      },
      { status: error.status || 500 }
    );
  }
}

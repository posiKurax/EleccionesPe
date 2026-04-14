import { readHistorySnapshots, readLatestHistorySnapshot } from "../api/participantes/history-store";
import { fetchOnpeSnapshot } from "./onpe";

function getSnapshotOnpeUpdatedAt(snapshot) {
  return snapshot?.totals?.data?.fechaActualizacion ?? null;
}

function mergeCurrentSnapshot(historySnapshots, snapshot) {
  const currentOnpeUpdatedAt = getSnapshotOnpeUpdatedAt(snapshot);
  const latestHistoryOnpeUpdatedAt = getSnapshotOnpeUpdatedAt(
    historySnapshots[historySnapshots.length - 1]
  );

  if (!snapshot) return historySnapshots;
  if (currentOnpeUpdatedAt && latestHistoryOnpeUpdatedAt === currentOnpeUpdatedAt) {
    return historySnapshots;
  }

  return [...historySnapshots, snapshot];
}

export async function getInitialDashboardPayload() {
  const [snapshot, previousSnapshot, historySnapshots] = await Promise.all([
    fetchOnpeSnapshot(),
    readLatestHistorySnapshot(),
    readHistorySnapshots(120)
  ]);

  return {
    ...snapshot,
    previousData: previousSnapshot?.data ?? null,
    previousTotals: previousSnapshot?.totals ?? null,
    historyData: mergeCurrentSnapshot(historySnapshots, snapshot)
  };
}
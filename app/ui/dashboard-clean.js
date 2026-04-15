"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const REFRESH_MS = 5 * 60 * 1000;
const RECENT_UPDATES_WINDOW = 9;

function formatTimestamp(value) {
  if (!value) return "Sin datos";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin datos";

  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "medium"
  }).format(date);
}

function formatCompactTimestamp(value) {
  if (!value) return "Sin hora";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin hora";

  return new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

function formatNumber(value, decimals = 0) {
  if (typeof value !== "number") return "Sin datos";

  return new Intl.NumberFormat("es-PE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(value);
}

function formatPercent(value) {
  if (typeof value !== "number") return "Sin datos";
  return `${formatNumber(value, 3)}%`;
}

function getParticipants(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
}

function getPartyLogoUrl(code) {
  const paddedCode = String(code ?? "").padStart(8, "0");
  return `https://resultadoelectoral.onpe.gob.pe/assets/img-reales/partidos/${paddedCode}.jpg`;
}

function getSnapshotParticipantVotes(snapshot, code) {
  const participant = getParticipants(snapshot?.data).find(
    (item) => item.codigoAgrupacionPolitica === code
  );

  return typeof participant?.totalVotosValidos === "number" ? participant.totalVotosValidos : null;
}

function getSnapshotOnpeUpdatedAt(snapshot) {
  return snapshot?.totals?.data?.fechaActualizacion ?? null;
}

function getSnapshotCountedPercent(snapshot) {
  const countedPercent = snapshot?.totals?.data?.actasContabilizadas;
  return typeof countedPercent === "number" ? countedPercent : null;
}

const PROJECTION_TARGETS = [90, 92, 94, 96, 98, 100];
const PROJECTION_SERIES_COLORS = ["#b14623", "#1f7a8c", "#7a5cfa", "#2f9e44", "#c2255c"];

function formatVoteShort(value) {
  if (typeof value !== "number") return "";
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return String(Math.round(value));
}

function buildCombinedProjectionChartData(participants) {
  const chartWidth = 900;
  const chartHeight = 360;
  const paddingTop = 36;
  const paddingRight = 84;
  const paddingBottom = 50;
  const paddingLeft = 72;
  const drawWidth = chartWidth - paddingLeft - paddingRight;
  const drawHeight = chartHeight - paddingTop - paddingBottom;

  const series = participants.map((participant, index) => ({
    code: participant.codigoAgrupacionPolitica,
    name: participant.nombreCandidato,
    color: PROJECTION_SERIES_COLORS[index % PROJECTION_SERIES_COLORS.length],
    currentCountedPercent: participant.currentCountedPercent,
    points: participant.projections.filter(
      (projection) => typeof projection.projectedVotes === "number"
    )
  }));

  const allValues = series.flatMap((item) => item.points.map((point) => point.projectedVotes));

  if (!allValues.length) {
    return {
      chartWidth,
      chartHeight,
      paddingLeft,
      paddingRight,
      paddingTop,
      paddingBottom,
      targets: PROJECTION_TARGETS,
      hasData: false,
      series: [],
      gridLines: [],
      currentX: null,
      currentPct: null
    };
  }

  const minVotes = Math.min(...allValues);
  const maxVotes = Math.max(...allValues);
  const voteRange = maxVotes - minVotes || 1;
  const paddedMin = minVotes - voteRange * 0.12;
  const paddedMax = maxVotes + voteRange * 0.12;
  const paddedRange = paddedMax - paddedMin;

  const stepX =
    PROJECTION_TARGETS.length > 1 ? drawWidth / (PROJECTION_TARGETS.length - 1) : 0;

  function toX(targetIndex) {
    return paddingLeft + stepX * targetIndex;
  }

  function toY(votes) {
    const normalized = (votes - paddedMin) / paddedRange;
    return chartHeight - paddingBottom - normalized * drawHeight;
  }

  const GRID_COUNT = 5;
  const gridLines = Array.from({ length: GRID_COUNT }, (_, i) => {
    const fraction = i / (GRID_COUNT - 1);
    const votes = paddedMin + fraction * paddedRange;
    const y = chartHeight - paddingBottom - fraction * drawHeight;
    return { y, votes };
  });

  const projectedSeries = series
    .map((item) => {
      const plottedPoints = item.points.map((point) => {
        const targetIndex = PROJECTION_TARGETS.indexOf(point.target);
        return {
          ...point,
          x: toX(targetIndex < 0 ? 0 : targetIndex),
          y: toY(point.projectedVotes)
        };
      });

      const path = plottedPoints
        .map((point, i) => {
          if (i === 0) return `M ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
          const prev = plottedPoints[i - 1];
          const cpX = (point.x - prev.x) / 3;
          return `C ${(prev.x + cpX).toFixed(1)} ${prev.y.toFixed(1)} ${(point.x - cpX).toFixed(1)} ${point.y.toFixed(1)} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
        })
        .join(" ");

      const baseY = chartHeight - paddingBottom;
      const first = plottedPoints[0];
      const last = plottedPoints[plottedPoints.length - 1];
      const areaPath = `${path} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;

      return { ...item, plottedPoints, path, areaPath };
    })
    .filter((item) => item.plottedPoints.length > 1);

  const currentPct =
    participants.find((p) => typeof p.currentCountedPercent === "number")
      ?.currentCountedPercent ?? null;

  let currentX = null;
  if (typeof currentPct === "number") {
    const lower = [...PROJECTION_TARGETS].reverse().find((t) => t <= currentPct);
    const upper = PROJECTION_TARGETS.find((t) => t > currentPct);
    if (lower !== undefined && upper !== undefined) {
      const lowerIdx = PROJECTION_TARGETS.indexOf(lower);
      const upperIdx = PROJECTION_TARGETS.indexOf(upper);
      const fraction = (currentPct - lower) / (upper - lower);
      currentX = toX(lowerIdx) + fraction * (toX(upperIdx) - toX(lowerIdx));
    } else if (lower !== undefined) {
      currentX = toX(PROJECTION_TARGETS.indexOf(lower));
    }
  }

  return {
    chartWidth,
    chartHeight,
    paddingLeft,
    paddingRight,
    paddingTop,
    paddingBottom,
    targets: PROJECTION_TARGETS,
    hasData: projectedSeries.length > 0,
    series: projectedSeries,
    gridLines,
    currentX,
    currentPct
  };
}

function getUniqueOnpeSnapshots(historySnapshots) {
  const snapshotsByUpdate = new Map();

  historySnapshots.forEach((snapshot) => {
    if (!snapshot?.fetchedAt) return;

    const onpeUpdatedAt = getSnapshotOnpeUpdatedAt(snapshot);
    const key = onpeUpdatedAt ?? snapshot.fetchedAt;
    snapshotsByUpdate.set(key, snapshot);
  });

  return Array.from(snapshotsByUpdate.values()).sort(
    (left, right) => new Date(left.fetchedAt) - new Date(right.fetchedAt)
  );
}

function buildVoteGainHistory(historySnapshots, participants) {
  if (!Array.isArray(historySnapshots) || historySnapshots.length < 2) return [];

  const orderedSnapshots = getUniqueOnpeSnapshots(historySnapshots);

  if (orderedSnapshots.length < 2) return [];

  return participants.map((participant) => {
    const gains = [];
    const progressIntervals = [];

    for (let index = 1; index < orderedSnapshots.length; index += 1) {
      const previousSnapshot = orderedSnapshots[index - 1];
      const currentSnapshot = orderedSnapshots[index];
      const previousVotes = getSnapshotParticipantVotes(
        previousSnapshot,
        participant.codigoAgrupacionPolitica
      );
      const currentVotes = getSnapshotParticipantVotes(
        currentSnapshot,
        participant.codigoAgrupacionPolitica
      );

      if (typeof previousVotes !== "number" || typeof currentVotes !== "number") {
        continue;
      }

      gains.push({
        to: getSnapshotOnpeUpdatedAt(currentSnapshot) ?? currentSnapshot.fetchedAt,
        gainedVotes: currentVotes - previousVotes,
        totalVotes: currentVotes
      });

      const previousCountedPercent = getSnapshotCountedPercent(previousSnapshot);
      const currentCountedPercent = getSnapshotCountedPercent(currentSnapshot);

      if (
        typeof previousCountedPercent === "number" &&
        typeof currentCountedPercent === "number" &&
        currentCountedPercent > previousCountedPercent
      ) {
        progressIntervals.push({
          countedDelta: currentCountedPercent - previousCountedPercent,
          gainedVotes: currentVotes - previousVotes
        });
      }
    }

    const recentGains = gains.slice(-RECENT_UPDATES_WINDOW);
    const recentProgressIntervals = progressIntervals.slice(-RECENT_UPDATES_WINDOW);
    const totalRecentGain = recentGains.length
      ? recentGains.reduce((accumulator, gain) => accumulator + gain.gainedVotes, 0)
      : null;
    const averageRecentGain = recentGains.length ? totalRecentGain / recentGains.length : null;
    const totalRecentCountedDelta = recentProgressIntervals.length
      ? recentProgressIntervals.reduce(
          (accumulator, interval) => accumulator + interval.countedDelta,
          0
        )
      : null;
    const averageVotesPerCountedPoint =
      typeof totalRecentGain === "number" &&
      typeof totalRecentCountedDelta === "number" &&
      totalRecentCountedDelta > 0
        ? totalRecentGain / totalRecentCountedDelta
        : null;

    const lastVotes = getSnapshotParticipantVotes(
      orderedSnapshots[orderedSnapshots.length - 1],
      participant.codigoAgrupacionPolitica
    );
    const currentCountedPercent = getSnapshotCountedPercent(
      orderedSnapshots[orderedSnapshots.length - 1]
    );
    const currentPorcentaje =
      typeof participant.porcentajeVotosValidos === "number" &&
      participant.porcentajeVotosValidos > 0
        ? participant.porcentajeVotosValidos
        : null;
    const estimatedCurrentTotalVotes =
      currentPorcentaje !== null && typeof lastVotes === "number"
        ? lastVotes / (currentPorcentaje / 100)
        : null;

    const projections = PROJECTION_TARGETS.map((target) => {
      if (typeof lastVotes !== "number" || typeof currentCountedPercent !== "number") {
        return {
          target,
          projectedVotes: null,
          projectedPercent: null,
          deltaVotes: null,
          reached: false
        };
      }

      if (target <= currentCountedPercent) {
        return {
          target,
          projectedVotes: lastVotes,
          projectedPercent: currentPorcentaje,
          deltaVotes: 0,
          reached: true
        };
      }

      if (typeof averageVotesPerCountedPoint !== "number") {
        return {
          target,
          projectedVotes: null,
          projectedPercent: null,
          deltaVotes: null,
          reached: false
        };
      }

      const deltaPercent = target - currentCountedPercent;
      const deltaVotes = averageVotesPerCountedPoint * deltaPercent;
      const pv = lastVotes + deltaVotes;
      const projectedTotalVotes =
        estimatedCurrentTotalVotes !== null && currentCountedPercent > 0
          ? estimatedCurrentTotalVotes * (target / currentCountedPercent)
          : null;
      const projectedPercent =
        projectedTotalVotes !== null ? (pv / projectedTotalVotes) * 100 : null;

      return {
        target,
        projectedVotes: pv,
        projectedPercent,
        deltaVotes,
        reached: false
      };
    });

    return {
      ...participant,
      gains,
      totalVotes: typeof lastVotes === "number" ? lastVotes : null,
      totalGain: totalRecentGain,
      averageGain: averageRecentGain,
      currentCountedPercent,
      averageVotesPerCountedPoint,
      projections,
      updatesCount: gains.length
    };
  });
}

export default function DashboardClean({
  activeView = "all",
  heading = "Presidenciales ONPE",
  description =
    "Consulta server-side al endpoint de participantes presidenciales de ONPE y refresco automatico cada 5 minutos.",
  maxParticipants,
  initialPayload = null,
  initialError = "",
  showVoteGainHistory = false
}) {
  const [data, setData] = useState(initialPayload?.data ?? null);
  const [totalsData, setTotalsData] = useState(initialPayload?.totals ?? null);
  const [historySnapshots, setHistorySnapshots] = useState(initialPayload?.historyData ?? []);
  const [previousParticipants, setPreviousParticipants] = useState(
    getParticipants(initialPayload?.previousData)
      .slice()
      .sort((left, right) => right.totalVotosValidos - left.totalVotosValidos)
  );
  const [isLoading, setIsLoading] = useState(!initialPayload && !initialError);
  const [error, setError] = useState(initialError);
  const [lastFetchedAt, setLastFetchedAt] = useState(initialPayload?.fetchedAt ?? "");

  async function loadData() {
    try {
      setError("");
      setIsLoading(true);

      const response = await fetch("/api/participantes", {
        cache: "no-store"
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload?.error || "No se pudo consultar ONPE");
      }

      setPreviousParticipants(
        getParticipants(payload?.previousData)
          .slice()
          .sort((left, right) => right.totalVotosValidos - left.totalVotosValidos)
      );
      setData(payload.data);
      setTotalsData(payload.totals);
      setHistorySnapshots(payload.historyData ?? []);
      setLastFetchedAt(payload.fetchedAt);
    } catch (fetchError) {
      setError(fetchError.message || "Error inesperado");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (!initialPayload && !initialError) {
      loadData();
    }

    const intervalId = window.setInterval(loadData, REFRESH_MS);
    return () => window.clearInterval(intervalId);
  }, []);

  const participants = getParticipants(data?.data)
    .slice()
    .sort((left, right) => right.totalVotosValidos - left.totalVotosValidos);
  const previousByCode = new Map(
    previousParticipants.map((participant) => [participant.codigoAgrupacionPolitica, participant])
  );
  const rankingRows = participants.map((participant, index) => {
    const previousSnapshotCurrent = previousByCode.get(participant.codigoAgrupacionPolitica);

    if (index === 0) {
      return {
        posicion: index + 1,
        ...participant,
        differenceVotes: null,
        differencePercent: null,
        previousDifferenceVotes: null,
        previousDifferencePercent: null,
        gapDelta: null
      };
    }

    const participantAbove = participants[index - 1];
    const previousSnapshotAbove = previousByCode.get(participantAbove.codigoAgrupacionPolitica);
    const currentGapVotes =
      (participantAbove.totalVotosValidos || 0) - (participant.totalVotosValidos || 0);
    const currentGapPercent =
      (participantAbove.porcentajeVotosValidos || 0) - (participant.porcentajeVotosValidos || 0);
    const previousGapVotes =
      previousSnapshotCurrent && previousSnapshotAbove
        ? (previousSnapshotAbove.totalVotosValidos || 0) -
          (previousSnapshotCurrent.totalVotosValidos || 0)
        : null;
    const gapDelta =
      typeof previousGapVotes === "number" ? currentGapVotes - previousGapVotes : null;

    return {
      posicion: index + 1,
      ...participant,
      differenceVotes: currentGapVotes,
      differencePercent: currentGapPercent,
      previousDifferenceVotes: previousGapVotes,
      previousDifferencePercent:
        previousSnapshotCurrent && previousSnapshotAbove
          ? (previousSnapshotAbove.porcentajeVotosValidos || 0) -
            (previousSnapshotCurrent.porcentajeVotosValidos || 0)
          : null,
      gapDelta
    };
  });

  const totalValidVotes = participants.reduce(
    (accumulator, participant) => accumulator + (participant.totalVotosValidos || 0),
    0
  );
  const leader = participants[0] ?? null;
  const onpeUpdatedAt = totalsData?.data?.fechaActualizacion ?? null;
  const visibleRankingRows =
    typeof maxParticipants === "number" ? rankingRows.slice(0, maxParticipants) : rankingRows;
  const isLimitedView = typeof maxParticipants === "number";
  const voteGainHistory =
    isLimitedView && showVoteGainHistory
      ? buildVoteGainHistory(historySnapshots, visibleRankingRows)
      : [];
  const combinedProjectionChart = buildCombinedProjectionChartData(voteGainHistory);

  return (
    <main className="page-shell">
      <section className="hero">
        <p className="eyebrow">Monitor electoral</p>
        <h1>{heading}</h1>
        <p className="hero-copy">{description}</p>
        <nav className="view-nav" aria-label="Vistas del tablero">
          <Link
            className={`view-link ${activeView === "all" ? "view-link-active" : ""}`}
            href="/"
          >
            Ranking completo
          </Link>
          <Link
            className={`view-link ${activeView === "top5" ? "view-link-active" : ""}`}
            href="/top-5"
          >
            Top 5
          </Link>
        </nav>
      </section>

      <section className="status-bar">
        <div>
          <span className="status-label">Ultima actualizacion ONPE</span>
          <strong>{formatTimestamp(onpeUpdatedAt)}</strong>
        </div>
        <div>
          <span className="status-label">Ultima consulta app</span>
          <strong>{formatTimestamp(lastFetchedAt)}</strong>
        </div>
        <button className="refresh-button" onClick={loadData} type="button">
          Actualizar ahora
        </button>
      </section>

      {isLoading ? (
        <section className="panel">
          <p>Cargando datos desde ONPE...</p>
        </section>
      ) : null}

      {error ? (
        <section className="panel error-panel">
          <h2>No se pudo consultar el endpoint</h2>
          <p>{error}</p>
          <p>
            Revisa las variables de entorno, en especial <code>ONPE_CF_CLEARANCE</code>.
          </p>
        </section>
      ) : null}

      {!isLoading && !error && participants.length > 0 ? (
        <section className="panel">
          <h2>Resumen general</h2>
          <dl className="details">
            <div className="detail-row">
              <dt>Total de votos validos listados</dt>
              <dd>{formatNumber(totalValidVotes)}</dd>
            </div>
            <div className="detail-row">
              <dt>Porcentaje contado</dt>
              <dd>{formatPercent(totalsData?.data?.actasContabilizadas)}</dd>
            </div>
            <div className="detail-row">
              <dt>Intervalo de refresco</dt>
              <dd>{REFRESH_MS / 60000} minutos</dd>
            </div>
          </dl>
        </section>
      ) : null}

      {!isLoading && !error && participants.length > 0 ? (
        <section className="panel ranking-panel">
          <div className="section-heading">
            <h2>{isLimitedView ? `Top ${maxParticipants} presidencial` : "Ranking presidencial"}</h2>
            {isLimitedView ? (
              <p className="section-note">
                Mostrando {visibleRankingRows.length} de {participants.length} candidaturas.
              </p>
            ) : null}
          </div>
          <div className="table-wrapper">
            <table className="results-table ranking-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Candidato</th>
                  <th>Votos validos</th>
                  <th>Diferencia actual</th>
                  <th>Diferencia anterior</th>
                  <th>Evolucion</th>
                </tr>
              </thead>
              <tbody>
                {visibleRankingRows.map((participant, index) => (
                  <tr key={participant.codigoAgrupacionPolitica}>
                    <td>
                      <span className="rank-chip">{participant.posicion ?? index + 1}</span>
                    </td>
                    <td className="candidate-cell">
                      <div className="candidate-block">
                        <img
                          alt={participant.nombreAgrupacionPolitica}
                          className="party-logo"
                          loading="lazy"
                          src={getPartyLogoUrl(participant.codigoAgrupacionPolitica)}
                        />
                        <div>
                          <strong className="candidate-name">{participant.nombreCandidato}</strong>
                          <div className="table-subtext candidate-party">
                            {participant.nombreAgrupacionPolitica}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="metric-cell">
                      <strong className="cell-main-value">
                        {formatNumber(participant.totalVotosValidos)}
                      </strong>
                      <div className="table-subtext">
                        {formatPercent(participant.porcentajeVotosValidos)}
                      </div>
                    </td>
                    <td className="difference-cell">
                      {index === 0 ? (
                        <span className="difference-empty">Lider actual</span>
                      ) : (
                        <>
                          <strong className="cell-main-value">
                            {formatNumber(participant.differenceVotes)} votos
                          </strong>
                          <div className="table-subtext">
                            {formatPercent(participant.differencePercent)}
                          </div>
                        </>
                      )}
                      <div className="table-subtext">Vs puesto superior actual</div>
                    </td>
                    <td className="difference-cell">
                      {index === 0 ? (
                        <span className="difference-empty">Sin referencia</span>
                      ) : typeof participant.previousDifferenceVotes === "number" ? (
                        <>
                          <strong className="cell-main-value">
                            {formatNumber(participant.previousDifferenceVotes)} votos
                          </strong>
                          <div className="table-subtext">
                            {formatPercent(participant.previousDifferencePercent)}
                          </div>
                        </>
                      ) : (
                        <span className="difference-empty">Sin referencia</span>
                      )}
                      <div className="table-subtext">Vs puesto superior consulta anterior</div>
                    </td>
                    <td className="difference-cell">
                      {index === 0 ? (
                        <span className="difference-empty">Sin referencia</span>
                      ) : typeof participant.gapDelta === "number" ? (
                        <strong className="cell-main-value">
                          {participant.gapDelta > 0 ? "+" : ""}
                          {formatNumber(participant.gapDelta)} votos
                        </strong>
                      ) : (
                        <span className="difference-empty">Sin referencia</span>
                      )}
                      <div className="table-subtext">
                        {typeof participant.gapDelta !== "number"
                          ? "Sin comparacion previa"
                          : participant.gapDelta > 0
                            ? "La brecha aumento"
                            : participant.gapDelta < 0
                              ? "La brecha disminuyo"
                              : "La brecha se mantuvo"}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {!isLoading && !error && voteGainHistory.length > 0 ? (
        <>
          <section className="panel history-panel">
            <div className="section-heading">
              <h2>Historial de votos ganados</h2>
              <p className="section-note">Los cinco candidatos alineados en una sola tabla comparativa.</p>
            </div>
            <div className="table-wrapper">
              <table className="results-table history-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Candidato</th>
                    <th>Total</th>
                    <th>Total ganado</th>
                    <th>Promedio</th>
                    <th>Historial reciente</th>
                  </tr>
                </thead>
                <tbody>
                  {voteGainHistory.map((participant) => (
                    <tr key={`history-${participant.codigoAgrupacionPolitica}`}>
                      <td>
                        <span className="rank-chip">{participant.posicion}</span>
                      </td>
                      <td className="candidate-cell">
                        <div className="candidate-block">
                          <img
                            alt={participant.nombreAgrupacionPolitica}
                            className="party-logo"
                            loading="lazy"
                            src={getPartyLogoUrl(participant.codigoAgrupacionPolitica)}
                          />
                          <div>
                            <strong className="candidate-name">{participant.nombreCandidato}</strong>
                            <div className="table-subtext">{participant.nombreAgrupacionPolitica}</div>
                          </div>
                        </div>
                      </td>
                      <td className="history-metric-cell">
                        <strong className="cell-main-value">
                          {typeof participant.totalVotes === "number"
                            ? formatNumber(participant.totalVotes)
                            : "Sin datos"}
                        </strong>
                        <div className="table-subtext">votos totales actuales</div>
                      </td>
                      <td className="history-metric-cell">
                        <strong className="cell-main-value">
                          {typeof participant.totalGain === "number"
                            ? `${participant.totalGain > 0 ? "+" : ""}${formatNumber(participant.totalGain)}`
                            : "Sin datos"}
                        </strong>
                        <div className="table-subtext">suma de ultimas {RECENT_UPDATES_WINDOW} actualizaciones</div>
                      </td>
                      <td className="history-metric-cell">
                        <strong className="cell-main-value">
                          {typeof participant.averageGain === "number"
                            ? `${participant.averageGain > 0 ? "+" : ""}${formatNumber(participant.averageGain, 1)}`
                            : "Sin datos"}
                        </strong>
                        <div className="table-subtext">promedio de ultimas {RECENT_UPDATES_WINDOW} actualizaciones</div>
                      </td>
                      <td>
                        {participant.gains.length > 0 ? (
                          <div className="history-inline-list">
                            {participant.gains.slice(-RECENT_UPDATES_WINDOW).reverse().map((gain) => (
                              <div
                                className="history-inline-item"
                                key={`${participant.codigoAgrupacionPolitica}-${gain.to}`}
                              >
                                <strong>
                                  {gain.gainedVotes > 0 ? "+" : ""}
                                  {formatNumber(gain.gainedVotes)}
                                </strong>
                                <span>{formatCompactTimestamp(gain.to)}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="difference-empty">Sin historial suficiente</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel projection-panel">
            <div className="section-heading">
              <h2>Proyecciones por avance ONPE</h2>
              <p className="section-note">Tendencia de las ultimas {RECENT_UPDATES_WINDOW} actualizaciones proyectada hacia 90, 92, 94, 96, 98 y 100% de actas contabilizadas.</p>
            </div>
            {combinedProjectionChart.hasData ? (
              <>
                <div className="projection-chart-wrap projection-chart-wrap-combined">
                  <svg
                    className="projection-chart projection-chart-combined"
                    viewBox={`0 0 ${combinedProjectionChart.chartWidth} ${combinedProjectionChart.chartHeight}`}
                    role="img"
                    aria-label="Grafico combinado de proyecciones de los 5 candidatos"
                  >
                    <defs>
                      {combinedProjectionChart.series.map((series) => (
                        <linearGradient
                          key={`grad-${series.code}`}
                          id={`grad-${series.code}`}
                          x1="0" y1="0" x2="0" y2="1"
                        >
                          <stop offset="0%" stopColor={series.color} stopOpacity="0.18" />
                          <stop offset="100%" stopColor={series.color} stopOpacity="0.01" />
                        </linearGradient>
                      ))}
                    </defs>

                    {/* Lineas horizontales de la grilla */}
                    {combinedProjectionChart.gridLines.map((line, i) => (
                      <g key={`grid-${i}`}>
                        <line
                          x1={combinedProjectionChart.paddingLeft}
                          y1={line.y}
                          x2={combinedProjectionChart.chartWidth - combinedProjectionChart.paddingRight}
                          y2={line.y}
                          className="projection-grid-line"
                        />
                        <text
                          x={combinedProjectionChart.paddingLeft - 8}
                          y={line.y + 4}
                          className="projection-y-label"
                          textAnchor="end"
                        >
                          {formatVoteShort(line.votes)}
                        </text>
                      </g>
                    ))}

                    {/* Etiquetas del eje X */}
                    {combinedProjectionChart.targets.map((target, i) => {
                      const x = combinedProjectionChart.paddingLeft +
                        (i / (combinedProjectionChart.targets.length - 1)) *
                        (combinedProjectionChart.chartWidth - combinedProjectionChart.paddingLeft - combinedProjectionChart.paddingRight);
                      return (
                        <text
                          key={`xlabel-${target}`}
                          x={x}
                          y={combinedProjectionChart.chartHeight - combinedProjectionChart.paddingBottom + 22}
                          className="projection-x-label"
                          textAnchor="middle"
                        >
                          {target}%
                        </text>
                      );
                    })}

                    {/* Marcador de posicion actual */}
                    {typeof combinedProjectionChart.currentX === "number" && (
                      <>
                        <line
                          x1={combinedProjectionChart.currentX}
                          y1={combinedProjectionChart.paddingTop}
                          x2={combinedProjectionChart.currentX}
                          y2={combinedProjectionChart.chartHeight - combinedProjectionChart.paddingBottom}
                          className="projection-current-line"
                        />
                        <text
                          x={combinedProjectionChart.currentX}
                          y={combinedProjectionChart.paddingTop - 10}
                          className="projection-current-label"
                          textAnchor="middle"
                        >
                          {formatPercent(combinedProjectionChart.currentPct)} actual
                        </text>
                      </>
                    )}

                    {/* Areas de relleno */}
                    {combinedProjectionChart.series.map((series) => (
                      <path
                        key={`area-${series.code}`}
                        d={series.areaPath}
                        fill={`url(#grad-${series.code})`}
                      />
                    ))}

                    {/* Lineas bezier */}
                    {combinedProjectionChart.series.map((series) => (
                      <path
                        key={`line-${series.code}`}
                        d={series.path}
                        className="projection-chart-line"
                        style={{ stroke: series.color }}
                      />
                    ))}

                    {/* Puntos */}
                    {combinedProjectionChart.series.map((series) =>
                      series.plottedPoints.map((point) => (
                        <circle
                          key={`dot-${series.code}-${point.target}`}
                          cx={point.x}
                          cy={point.y}
                          r={point.reached ? "5" : "4"}
                          className="projection-chart-point"
                          style={{
                            stroke: series.color,
                            fill: point.reached ? series.color : "#fffbf5"
                          }}
                        />
                      ))
                    )}

                    {/* Etiquetas de valor final (100%) */}
                    {combinedProjectionChart.series.map((series) => {
                      const last = series.plottedPoints[series.plottedPoints.length - 1];
                      return (
                        <text
                          key={`endlabel-${series.code}`}
                          x={last.x + 10}
                          y={last.y + 4}
                          className="projection-end-label"
                          style={{ fill: series.color }}
                        >
                          <tspan>{formatVoteShort(last.projectedVotes)}</tspan>
                          {typeof last.projectedPercent === "number" && (
                            <tspan dx="4" className="projection-end-label-pct">
                              {last.projectedPercent.toFixed(2)}%
                            </tspan>
                          )}
                        </text>
                      );
                    })}
                  </svg>
                </div>

                <div className="projection-legend">
                  {combinedProjectionChart.series.map((series) => (
                    <div className="projection-legend-item" key={`legend-${series.code}`}>
                      <span className="projection-legend-dot" style={{ backgroundColor: series.color }} />
                      <span>{series.name}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <span className="difference-empty">Sin datos suficientes para graficar</span>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}

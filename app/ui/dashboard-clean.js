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

const PROJECTION_TARGETS = [80, 84, 88, 92, 96, 100];
const PROJECTION_SERIES_COLORS = ["#b14623", "#1f7a8c", "#7a5cfa", "#2f9e44", "#c2255c"];

function buildCombinedProjectionChartData(participants) {
  const chartWidth = 860;
  const chartHeight = 280;
  const paddingTop = 22;
  const paddingRight = 20;
  const paddingBottom = 22;
  const paddingLeft = 22;

  const series = participants.map((participant, index) => ({
    code: participant.codigoAgrupacionPolitica,
    name: participant.nombreCandidato,
    color: PROJECTION_SERIES_COLORS[index % PROJECTION_SERIES_COLORS.length],
    points: participant.projections.filter(
      (projection) => typeof projection.projectedVotes === "number"
    )
  }));

  const allValues = series.flatMap((item) => item.points.map((point) => point.projectedVotes));

  if (!allValues.length) {
    return {
      chartWidth,
      chartHeight,
      targets: PROJECTION_TARGETS,
      hasData: false,
      series: []
    };
  }

  const minVotes = Math.min(...allValues);
  const maxVotes = Math.max(...allValues);
  const voteRange = maxVotes - minVotes || 1;
  const stepX =
    PROJECTION_TARGETS.length > 1
      ? (chartWidth - paddingLeft - paddingRight) / (PROJECTION_TARGETS.length - 1)
      : 0;

  const projectedSeries = series
    .map((item) => {
      const plottedPoints = item.points.map((point) => {
        const targetIndex = PROJECTION_TARGETS.indexOf(point.target);
        const x = paddingLeft + stepX * (targetIndex < 0 ? 0 : targetIndex);
        const normalized = (point.projectedVotes - minVotes) / voteRange;
        const y =
          chartHeight -
          paddingBottom -
          normalized * (chartHeight - paddingTop - paddingBottom);

        return {
          ...point,
          x,
          y
        };
      });

      const path = plottedPoints
        .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
        .join(" ");

      return {
        ...item,
        plottedPoints,
        path
      };
    })
    .filter((item) => item.plottedPoints.length > 1);

  return {
    chartWidth,
    chartHeight,
    targets: PROJECTION_TARGETS,
    hasData: projectedSeries.length > 0,
    series: projectedSeries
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
    const projections = PROJECTION_TARGETS.map((target) => {
      if (typeof lastVotes !== "number" || typeof currentCountedPercent !== "number") {
        return {
          target,
          projectedVotes: null,
          deltaVotes: null,
          reached: false
        };
      }

      if (target <= currentCountedPercent) {
        return {
          target,
          projectedVotes: lastVotes,
          deltaVotes: 0,
          reached: true
        };
      }

      if (typeof averageVotesPerCountedPoint !== "number") {
        return {
          target,
          projectedVotes: null,
          deltaVotes: null,
          reached: false
        };
      }

      const deltaPercent = target - currentCountedPercent;
      const deltaVotes = averageVotesPerCountedPoint * deltaPercent;

      return {
        target,
        projectedVotes: lastVotes + deltaVotes,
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
              <p className="section-note">Estimacion por tendencia reciente hacia 80, 84, 88, 92, 96 y 100% de actas contabilizadas.</p>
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
                    {combinedProjectionChart.series.map((series) => (
                      <g key={`series-${series.code}`}>
                        <path
                          className="projection-chart-line"
                          d={series.path}
                          style={{ stroke: series.color }}
                        />
                        {series.plottedPoints.map((point) => (
                          <circle
                            className="projection-chart-point"
                            key={`${series.code}-${point.target}`}
                            cx={point.x}
                            cy={point.y}
                            r="3.6"
                            style={{ stroke: series.color }}
                          />
                        ))}
                      </g>
                    ))}
                  </svg>
                  <div className="projection-chart-labels" aria-hidden="true">
                    {combinedProjectionChart.targets.map((target) => (
                      <span key={`combined-label-${target}`}>{target}%</span>
                    ))}
                  </div>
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

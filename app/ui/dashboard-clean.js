"use client";

import { useEffect, useState } from "react";

const REFRESH_MS = 5 * 60 * 1000;

function formatTimestamp(value) {
  if (!value) return "Sin datos";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin datos";

  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
    timeStyle: "medium"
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

export default function DashboardClean() {
  const [data, setData] = useState(null);
  const [totalsData, setTotalsData] = useState(null);
  const [previousParticipants, setPreviousParticipants] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastFetchedAt, setLastFetchedAt] = useState("");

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
        getParticipants(data?.data)
          .slice()
          .sort((left, right) => right.totalVotosValidos - left.totalVotosValidos)
      );
      setData(payload.data);
      setTotalsData(payload.totals);
      setLastFetchedAt(payload.fetchedAt);
    } catch (fetchError) {
      setError(fetchError.message || "Error inesperado");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadData();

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
    if (index === 0) {
      return {
        ...participant,
        differenceVotes: null,
        differencePercent: null,
        previousDifferenceVotes: null,
        previousDifferencePercent: null,
        gapDelta: null
      };
    }

    const participantAbove = participants[index - 1];
    const previousSnapshotCurrent = previousByCode.get(participant.codigoAgrupacionPolitica);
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

  return (
    <main className="page-shell">
      <section className="hero">
        <p className="eyebrow">Monitor electoral</p>
        <h1>Presidenciales ONPE</h1>
        <p className="hero-copy">
          Consulta server-side al endpoint de participantes presidenciales de ONPE y refresco
          automatico cada 5 minutos.
        </p>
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
          <h2>Ranking presidencial</h2>
          <div className="table-wrapper">
            <table className="results-table ranking-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Candidato</th>
                  <th>Votos validos</th>
                  <th>Diferencia anterior</th>
                  <th>Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {rankingRows.map((participant, index) => (
                  <tr key={participant.codigoAgrupacionPolitica}>
                    <td>
                      <span className="rank-chip">{index + 1}</span>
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
                      <div className="table-subtext">
                        {typeof participant.gapDelta === "number"
                          ? `${participant.gapDelta > 0 ? "+" : ""}${formatNumber(participant.gapDelta)} votos vs consulta anterior`
                          : "Sin comparacion previa"}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </main>
  );
}

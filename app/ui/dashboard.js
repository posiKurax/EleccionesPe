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

function getTrend(gapDelta) {
  if (typeof gapDelta !== "number") {
    return {
      arrow: "-",
      label: "Sin referencia",
      className: "trend-neutral"
    };
  }

  if (gapDelta > 0) {
    return {
      arrow: "↑",
      label: "Aumenta",
      className: "trend-up"
    };
  }

  if (gapDelta < 0) {
    return {
      arrow: "↓",
      label: "Disminuye",
      className: "trend-down"
    };
  }

  return {
    arrow: "→",
    label: "Se mantiene",
    className: "trend-neutral"
  };
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [previousParticipants, setPreviousParticipants] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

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
      setLastUpdated(payload.fetchedAt);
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
        gapDelta: null,
        trend: getTrend(null)
      };
    }

    const previousParticipant = participants[index - 1];
    const previousSnapshotCurrent = previousByCode.get(participant.codigoAgrupacionPolitica);
    const previousSnapshotAbove = previousByCode.get(previousParticipant.codigoAgrupacionPolitica);
    const currentGapVotes =
      (previousParticipant.totalVotosValidos || 0) - (participant.totalVotosValidos || 0);
    const currentGapPercent =
      (previousParticipant.porcentajeVotosValidos || 0) - (participant.porcentajeVotosValidos || 0);
    const previousGapVotes =
      previousSnapshotCurrent && previousSnapshotAbove
        ? (previousSnapshotAbove.totalVotosValidos || 0) - (previousSnapshotCurrent.totalVotosValidos || 0)
        : null;
    const gapDelta =
      typeof previousGapVotes === "number" ? currentGapVotes - previousGapVotes : null;

    return {
      ...participant,
      differenceVotes: currentGapVotes,
      differencePercent: currentGapPercent,
      gapDelta,
      trend: getTrend(gapDelta)
    };
  });
  const leader = participants[0] ?? null;
  const totalValidVotes = participants.reduce(
    (accumulator, participant) => accumulator + (participant.totalVotosValidos || 0),
    0
  );

  return (
    <main className="page-shell">
      <section className="hero">
        <p className="eyebrow">Monitor electoral</p>
        <h1>Presidenciales ONPE</h1>
        <p className="hero-copy">
          Consulta server-side al endpoint de participantes presidenciales de ONPE y refresco automatico cada 5 minutos.
        </p>
      </section>

      <section className="status-bar">
        <div>
          <span className="status-label">Ultima consulta</span>
          <strong>{formatTimestamp(lastUpdated)}</strong>
        </div>
        <div>
          <span className="status-label">Candidaturas</span>
          <strong>{formatNumber(participants.length)}</strong>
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

      {!isLoading && !error && leader ? (
        <section className="grid">
          <article className="card metric-card">
            <p className="metric-label">Primer lugar</p>
            <h2 className="metric-value">{leader.nombreCandidato}</h2>
            <p className="metric-note">{leader.nombreAgrupacionPolitica}</p>
          </article>
          <article className="card metric-card">
            <p className="metric-label">Votos validos</p>
            <h2 className="metric-value">{formatNumber(leader.totalVotosValidos)}</h2>
            <p className="metric-note">{formatPercent(leader.porcentajeVotosValidos)}</p>
          </article>
          <article className="card metric-card">
            <p className="metric-label">Votos emitidos</p>
            <h2 className="metric-value">{formatPercent(leader.porcentajeVotosEmitidos)}</h2>
            <p className="metric-note">Porcentaje sobre votos emitidos</p>
          </article>
        </section>
      ) : null}

      {!isLoading && !error && participants.length > 0 ? (
        <section className="panel">
          <h2>Resumen general</h2>
          <dl className="details">
            <div className="detail-row">
              <dt>Total de candidaturas</dt>
              <dd>{formatNumber(participants.length)}</dd>
            </div>
            <div className="detail-row">
              <dt>Total de votos validos listados</dt>
              <dd>{formatNumber(totalValidVotes)}</dd>
            </div>
            <div className="detail-row">
              <dt>Codigo agrupacion lider</dt>
              <dd>{formatNumber(leader?.codigoAgrupacionPolitica)}</dd>
            </div>
            <div className="detail-row">
              <dt>DNI candidato lider</dt>
              <dd>{leader?.dniCandidato ?? "Sin datos"}</dd>
            </div>
            <div className="detail-row">
              <dt>Intervalo de refresco</dt>
              <dd>{REFRESH_MS / 60000} minutos</dd>
            </div>
          </dl>
        </section>
      ) : null}

      {!isLoading && !error && participants.length > 0 ? (
        <section className="panel">
          <h2>Ranking presidencial</h2>
          <div className="table-wrapper">
            <table className="results-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Candidato</th>
                  <th>Votos validos</th>
                  <th>Tendencia</th>
                  <th>Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {rankingRows.map((participant, index) => (
                  <tr key={participant.codigoAgrupacionPolitica}>
                    <td>{index + 1}</td>
                    <td>
                      <strong>{participant.nombreCandidato}</strong>
                      <div className="table-subtext">{participant.nombreAgrupacionPolitica}</div>
                      <div className="table-subtext">DNI {participant.dniCandidato}</div>
                    </td>
                    <td>
                      <strong>{formatNumber(participant.totalVotosValidos)}</strong>
                      <div className="table-subtext">{formatPercent(participant.porcentajeVotosValidos)}</div>
                    </td>
                    <td>
                      <span className={`trend-badge ${participant.trend.className}`}>
                        {participant.trend.arrow} {participant.trend.label}
                      </span>
                      <div className="table-subtext">
                        {typeof participant.gapDelta === "number"
                          ? `${participant.gapDelta > 0 ? "+" : ""}${formatNumber(participant.gapDelta)} votos vs consulta anterior`
                          : "Sin comparacion previa"}
                      </div>
                    </td>
                    <td>
                      {index === 0 ? (
                        <span className="table-subtext">Sin diferencia por ir primero</span>
                      ) : (
                        <>
                          <strong>{formatNumber(participant.differenceVotes)} votos</strong>
                          <div className="table-subtext">{formatPercent(participant.differencePercent)}</div>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {!isLoading && !error ? (
        <section className="panel">
          <h2>Respuesta completa</h2>
          <pre>{JSON.stringify(data, null, 2)}</pre>
        </section>
      ) : null}
    </main>
  );
}

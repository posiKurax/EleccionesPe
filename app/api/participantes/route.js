const PARTICIPANTES_URL =
  "https://resultadoelectoral.onpe.gob.pe/presentacion-backend/resumen-general/participantes";
const TOTALES_URL =
  "https://resultadoelectoral.onpe.gob.pe/presentacion-backend/resumen-general/totales";

function buildRequestUrl(baseUrl) {
  const url = new URL(baseUrl);
  url.searchParams.set("idEleccion", process.env.ONPE_ELECCION_ID || "10");
  url.searchParams.set("tipoFiltro", process.env.ONPE_TIPO_FILTRO || "eleccion");
  return url.toString();
}

function buildHeaders() {
  const headers = {
    accept: "*/*",
    "accept-language": "es-ES,es;q=0.7",
    "content-type": "application/json",
    priority: "u=1, i",
    referer: "https://resultadoelectoral.onpe.gob.pe/main/resumen",
    "sec-ch-ua": '"Brave";v="147", "Not.A/Brand";v="8", "Chromium";v="147"',
    "sec-ch-ua-mobile": "?0",
    "sec-ch-ua-platform": '"Windows"',
    "sec-fetch-dest": "empty",
    "sec-fetch-mode": "cors",
    "sec-fetch-site": "same-origin",
    "sec-gpc": "1",
    "user-agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36"
  };

  const clearance = process.env.ONPE_CF_CLEARANCE;
  if (clearance) {
    headers.Cookie = `cf_clearance=${clearance}`;
  }

  return headers;
}

export async function GET() {
  try {
    const headers = buildHeaders();
    const [participantsResponse, totalsResponse] = await Promise.all([
      fetch(buildRequestUrl(PARTICIPANTES_URL), {
        method: "GET",
        headers,
        cache: "no-store"
      }),
      fetch(buildRequestUrl(TOTALES_URL), {
        method: "GET",
        headers,
        cache: "no-store"
      })
    ]);

    const [participantsText, totalsText] = await Promise.all([
      participantsResponse.text(),
      totalsResponse.text()
    ]);

    let parsedParticipants = participantsText;
    let parsedTotals = totalsText;

    try {
      parsedParticipants = JSON.parse(participantsText);
    } catch {
      parsedParticipants = participantsText;
    }

    try {
      parsedTotals = JSON.parse(totalsText);
    } catch {
      parsedTotals = totalsText;
    }

    if (!participantsResponse.ok) {
      return Response.json(
        {
          error: "ONPE devolvio una respuesta no exitosa para participantes",
          status: participantsResponse.status,
          details: parsedParticipants
        },
        { status: participantsResponse.status }
      );
    }

    if (!totalsResponse.ok) {
      return Response.json(
        {
          error: "ONPE devolvio una respuesta no exitosa para totales",
          status: totalsResponse.status,
          details: parsedTotals
        },
        { status: totalsResponse.status }
      );
    }

    return Response.json({
      source: buildRequestUrl(PARTICIPANTES_URL),
      fetchedAt: new Date().toISOString(),
      data: parsedParticipants,
      totals: parsedTotals
    });
  } catch (error) {
    return Response.json(
      {
        error: "Fallo la consulta al endpoint de ONPE",
        details: error.message
      },
      { status: 500 }
    );
  }
}

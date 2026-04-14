import { getInitialDashboardPayload } from "../lib/dashboard-data";
import Dashboard from "../ui/dashboard-clean";

export const metadata = {
  title: "Top 5 ONPE",
  description: "Vista resumida con los 5 primeros candidatos presidenciales de ONPE"
};

export const dynamic = "force-dynamic";

export default async function TopFivePage() {
  try {
    const initialPayload = await getInitialDashboardPayload();

    return (
      <Dashboard
        activeView="top5"
        heading="Top 5 presidencial ONPE"
        description="Vista resumida con los cinco primeros puestos y sus votos validos, diferencia actual, diferencia anterior y evolucion."
        initialPayload={initialPayload}
        maxParticipants={5}
        showVoteGainHistory
      />
    );
  } catch (error) {
    return (
      <Dashboard
        activeView="top5"
        heading="Top 5 presidencial ONPE"
        description="Vista resumida con los cinco primeros puestos y sus votos validos, diferencia actual, diferencia anterior y evolucion."
        initialError={error.message || "No se pudo consultar ONPE"}
        maxParticipants={5}
        showVoteGainHistory
      />
    );
  }
}
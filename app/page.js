import { getInitialDashboardPayload } from "./lib/dashboard-data";
import Dashboard from "./ui/dashboard-clean";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  try {
    const initialPayload = await getInitialDashboardPayload();
    return <Dashboard activeView="all" initialPayload={initialPayload} />;
  } catch (error) {
    return <Dashboard activeView="all" initialError={error.message || "No se pudo consultar ONPE"} />;
  }
}

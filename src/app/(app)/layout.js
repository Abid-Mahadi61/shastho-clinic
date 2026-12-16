import AppHeader from "@/components/AppHeader";
import AppNav from "@/components/AppNav";
import IdleWatcher from "@/components/IdleWatcher";
import BreakGlassBanner from "@/components/BreakGlassBanner";
import { requireUser } from "@/lib/guard";
import { IDLE_TIMEOUT_MINUTES, IDLE_WARNING_SECONDS } from "@/lib/config";

export default async function AppLayout({ children }) {
  const user = await requireUser();
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AppHeader user={user} />
      <IdleWatcher timeoutMinutes={IDLE_TIMEOUT_MINUTES} warningSeconds={IDLE_WARNING_SECONDS} />
      <div style={{ flex: 1, display: "flex", flexWrap: "wrap", alignItems: "stretch" }}>
        <AppNav user={user} />
        <main
          style={{
            flex: "999 1 560px",
            minWidth: 0,
            padding: "28px 32px",
            display: "flex",
            flexDirection: "column",
            gap: 20,
          }}
        >
          <BreakGlassBanner user={user} />
          {children}
        </main>
      </div>
    </div>
  );
}

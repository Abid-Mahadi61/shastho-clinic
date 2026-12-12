import AppHeader from "@/components/AppHeader";
import AppNav from "@/components/AppNav";
import { requireUser } from "@/lib/guard";

export default async function AppLayout({ children }) {
  const user = await requireUser();
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <AppHeader user={user} />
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
          {children}
        </main>
      </div>
    </div>
  );
}

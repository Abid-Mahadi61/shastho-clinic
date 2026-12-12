import { logout } from "@/app/actions/auth";

export default function LogoutButton() {
  return (
    <form action={logout}>
      <button
        type="submit"
        data-testid="app-logout-button"
        style={{
          background: "transparent",
          border: 0,
          color: "var(--header-ink)",
          font: "inherit",
          fontSize: 14,
          fontWeight: 500,
          textDecoration: "underline",
          cursor: "pointer",
          minHeight: 40,
        }}
      >
        Sign out
      </button>
    </form>
  );
}

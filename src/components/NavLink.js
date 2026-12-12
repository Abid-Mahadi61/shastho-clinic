"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLink({ href, testId, children }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      data-testid={testId}
      aria-current={active ? "page" : undefined}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        minHeight: 40,
        padding: "0 12px",
        borderRadius: 8,
        textDecoration: "none",
        fontSize: 14,
        fontWeight: active ? 600 : 500,
        color: active ? "var(--header)" : "var(--ink-2)",
        background: active ? "#E1F0EB" : "transparent",
      }}
    >
      {children}
    </Link>
  );
}

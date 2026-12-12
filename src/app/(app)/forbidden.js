import AccessDenied from "@/components/AccessDenied";

// Renders inside the app shell (header and menu) with HTTP 403.
export default function Forbidden() {
  return <AccessDenied />;
}

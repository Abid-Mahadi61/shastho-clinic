import "@fontsource-variable/inter";
import "./globals.css";

export const metadata = {
  title: "Shastho Clinic (demo)",
  description: "Demo outpatient clinic app with synthetic data. Not medical software.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

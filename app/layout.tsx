import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Enterprise GitHub Content Governance",
  description: "Microsoft-style governed multi-agent content pipeline",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#0f172a" }}>{children}</body>
    </html>
  );
}

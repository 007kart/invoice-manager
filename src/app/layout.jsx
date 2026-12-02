import "./globals.css";

export const metadata = {
  title: { default: "Ledgerly", template: "%s · Ledgerly" },
  description: "Invoices, expense approvals and monthly reports for small companies.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}

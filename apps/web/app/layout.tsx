import type { ReactNode } from "react";
import "@timeprint/ui/styles.css";

export const metadata = {
  title: "TimePrint — Your time statement",
  description: "Know where your life goes. A private personal time statement.",
};
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

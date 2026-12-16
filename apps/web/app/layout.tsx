import type { Metadata } from "next";
import { APP_NAME } from "@gear/shared";
import "./styles.css";

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Camera rental inventory tracking",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

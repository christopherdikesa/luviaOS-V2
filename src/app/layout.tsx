import type { Metadata } from "next";
import { Shell } from "@/components/Nav";
import "./globals.css";
export const metadata: Metadata = { title: "Luvia", description: "Poste de travail de l’agence" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body><Shell>{children}</Shell></body></html>;
}

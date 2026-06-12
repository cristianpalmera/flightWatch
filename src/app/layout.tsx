import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FlightWatch — monitoreo inteligente de vuelos",
  description:
    "Describe tu viaje en una frase y te avisamos por correo cuando sea buen momento para comprar.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}

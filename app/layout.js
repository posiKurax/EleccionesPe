import "./globals.css";

export const metadata = {
  title: "Presidenciales ONPE",
  description: "Consulta periodica del endpoint de participantes presidenciales de ONPE"
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'horario-óptimo · UniSched Optimizer',
  description:
    'Genera horarios universitarios sin choques a partir del PDF o imagen oficial de tu escuela, o ármalo a mano con exportación a .ics e impresión.',
  openGraph: {
    title: 'horario-óptimo · UniSched Optimizer',
    description:
      'Solver determinista de horarios universitarios con lectura local de PDF/OCR, modo manual persistente y exportación a .ics.',
    type: 'website',
    locale: 'es_MX',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}

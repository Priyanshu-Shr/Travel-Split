import type { Metadata } from 'next';
import { ToastProvider } from '@/components/ui/ToastProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'TripSplit — Plan Routes, Split Fairly, Settle Smart',
  description:
    'Collaborative group trip planner with multi-stop routes, late-joiner/early-leaver fairness, live balances, and minimised settlement.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}

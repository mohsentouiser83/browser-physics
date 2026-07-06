import { motion } from 'framer-motion';
import { Outlet } from 'react-router-dom';
import { Toolbar } from '@/features/toolbar/components/Toolbar';

export function AppShell() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-app">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(95,111,255,0.1),transparent_24%),linear-gradient(180deg,rgba(255,255,255,0.4),transparent_34%)]" />
      <Toolbar />
      <main className="flex min-h-screen flex-col px-4 py-4 lg:px-6 lg:pl-32">
        <header className="glass-panel mb-4 px-5 py-4">
          <p className="section-label">Browser Physics</p>
          <h1 className="mt-1 text-2xl font-semibold text-primary">Sandbox for controlled chaos</h1>
          <p className="mt-1 text-sm text-secondary">
            Drag bodies and hit them with the working tools.
          </p>
        </header>
        <motion.section layout className="glass-panel min-h-[calc(100vh-9rem)] overflow-hidden">
          <div className="h-full min-h-[calc(100vh-9rem)]">
            <Outlet />
          </div>
        </motion.section>
      </main>
    </div>
  );
}

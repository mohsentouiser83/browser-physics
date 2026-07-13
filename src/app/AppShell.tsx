import { motion } from 'framer-motion';
import { Outlet } from 'react-router-dom';

export function AppShell() {
  return (
    <div className="relative h-screen overflow-hidden bg-app">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(237,177,74,0.15),transparent_28%),radial-gradient(circle_at_bottom,rgba(120,145,180,0.12),transparent_34%),linear-gradient(180deg,#111723,#0a0e14)]" />
      <main className="h-screen">
        <motion.section layout className="h-full overflow-hidden">
          <Outlet />
        </motion.section>
      </main>
    </div>
  );
}

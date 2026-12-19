import { useState } from "react";
import Sidebar from "./sidebar";
import Header from "./header";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";

type MainLayoutProps = {
  children: React.ReactNode;
};

export default function MainLayout({ children }: MainLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [location] = useLocation();

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  const closeSidebar = () => {
    setSidebarOpen(false);
  };

  return (
    <div className="relative h-screen w-full overflow-hidden bg-md-surface text-md-on-surface flex">
      {/* Decorative organic Material You atmospheric blur shapes */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      >
        <div className="absolute -top-32 right-0 translate-x-1/4 h-[28rem] w-[28rem] rounded-[100px] rounded-tr-[20px] bg-md-secondary-container/70 dark:bg-md-primary/15 blur-3xl mix-blend-multiply dark:mix-blend-normal" />
        <div className="absolute top-1/2 -left-32 -translate-x-1/4 h-[24rem] w-[24rem] rounded-full bg-md-tertiary-container/50 dark:bg-md-tertiary/15 blur-3xl mix-blend-multiply dark:mix-blend-normal" />
        <div className="absolute -bottom-32 right-1/4 translate-y-1/4 h-[22rem] w-[22rem] rounded-full bg-md-primary-container/55 dark:bg-md-primary-container/20 blur-3xl mix-blend-multiply dark:mix-blend-normal" />
      </div>

      <Sidebar isOpen={sidebarOpen} onClose={closeSidebar} />

      {/* Overlay for mobile sidebar (kept below z-40 Sidebar) */}
      {sidebarOpen && (
        <div
          className="md:hidden fixed inset-0 bg-md-on-surface/35 dark:bg-black/60 backdrop-blur-sm z-30 transition-opacity duration-300 ease-md"
          onClick={closeSidebar}
        />
      )}

      <div className="relative z-10 flex-1 min-w-0 flex flex-col overflow-hidden bg-transparent">
        <Header onToggleSidebar={toggleSidebar} />

        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden scroll-smooth p-4 md:p-6 lg:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={location}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
              className="min-h-full w-full min-w-0 max-w-7xl mx-auto"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

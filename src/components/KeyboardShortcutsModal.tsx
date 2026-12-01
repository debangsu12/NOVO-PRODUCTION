import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Command, Sparkles, Search, Compass, Send, FolderSync, TrendingUp, SunMoon, ArrowUp } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  description: string;
  category: 'Navigation' | 'Actions' | 'Tools';
  icon: React.ElementType;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({ isOpen, onClose }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const shortcuts: ShortcutItem[] = [
    {
      keys: ['/'],
      description: 'Focus search or open site directory',
      category: 'Navigation',
      icon: Search,
    },
    {
      keys: ['⌘', 'K'],
      description: 'Open quick directory / command palette',
      category: 'Navigation',
      icon: Command,
    },
    {
      keys: ['S'],
      description: 'Jump to Core Services & Catalog',
      category: 'Navigation',
      icon: Compass,
    },
    {
      keys: ['I'],
      description: 'Jump to Key Impact & Retention metrics',
      category: 'Navigation',
      icon: TrendingUp,
    },
    {
      keys: ['W'],
      description: 'Jump to Google Workspace Studio Hub',
      category: 'Navigation',
      icon: FolderSync,
    },
    {
      keys: ['B'],
      description: 'Jump to Booking & Consultation form',
      category: 'Navigation',
      icon: Send,
    },
    {
      keys: ['H'],
      description: 'Scroll to top of page',
      category: 'Navigation',
      icon: ArrowUp,
    },
    {
      keys: ['T'],
      description: 'Toggle theme (Light ↔ Midnight)',
      category: 'Actions',
      icon: SunMoon,
    },
    {
      keys: ['Esc'],
      description: 'Close modals, drawers, or blur inputs',
      category: 'Actions',
      icon: X,
    },
    {
      keys: ['?'],
      description: 'Show this keyboard shortcuts cheat sheet',
      category: 'Tools',
      icon: Sparkles,
    },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          {/* Backdrop blur overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1A2E30]/70 dark:bg-black/80 backdrop-blur-sm"
            aria-hidden="true"
          />

          <div className="min-h-full flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-lg bg-white dark:bg-[#121D24] rounded-2xl shadow-2xl border border-[#E5DCD5] dark:border-[#223544] overflow-hidden my-8 z-10 text-left"
              role="dialog"
              aria-modal="true"
              aria-label="Keyboard Shortcuts"
            >
              {/* Header */}
              <div className="p-5 sm:p-6 bg-[#FFF5F0] dark:bg-[#16242F] border-b border-[#E5DCD5] dark:border-[#223544] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#2A8080]/10 dark:bg-[#36D1DC]/15 flex items-center justify-center text-[#2A8080] dark:text-[#36D1DC]">
                    <Command className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-bold text-[#1A2E30] dark:text-[#F0F6F6] leading-none">
                      Keyboard Shortcuts
                    </h3>
                    <p className="text-xs text-[#536060] dark:text-[#94A7B0] mt-1">
                      Navigate faster with single-key triggers
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-lg text-stone-500 hover:text-[#1A2E30] dark:hover:text-white hover:bg-stone-200/60 dark:hover:bg-[#1E303D] transition-colors cursor-pointer"
                  aria-label="Close shortcuts dialog"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* List */}
              <div className="p-5 sm:p-6 space-y-2.5 max-h-[65vh] overflow-y-auto">
                {shortcuts.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5 rounded-xl hover:bg-stone-50 dark:hover:bg-[#182631] transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-4 h-4 text-[#2A8080] dark:text-[#36D1DC] shrink-0" />
                        <span className="text-xs font-medium text-[#1A2E30] dark:text-[#F0F6F6]">
                          {item.description}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 ml-3">
                        {item.keys.map((k, kIdx) => (
                          <kbd
                            key={kIdx}
                            className="px-2 py-1 text-[11px] font-mono font-bold text-[#1A2E30] dark:text-[#F0F6F6] bg-stone-100 dark:bg-[#1E303D] border border-stone-300 dark:border-[#2D4456] rounded-md shadow-2xs min-w-[24px] text-center"
                          >
                            {k}
                          </kbd>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="p-4 bg-stone-50 dark:bg-[#0E171E] border-t border-[#E5DCD5] dark:border-[#223544] flex items-center justify-between text-xs text-[#536060] dark:text-[#94A7B0]">
                <span>Shortcuts are disabled while typing in text inputs.</span>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-stone-200/80 dark:bg-[#1E303D] font-bold">
                  Esc to close
                </span>
              </div>
            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};

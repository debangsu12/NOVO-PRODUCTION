import React from 'react';
import { motion } from 'framer-motion';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeSwitcherProps {
  variant?: 'compact' | 'segmented' | 'inline';
  className?: string;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { theme, toggleTheme, setTheme, isMidnight } = useTheme();

  if (variant === 'segmented') {
    return (
      <div 
        className={`inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-[#1E293B] border border-slate-200 dark:border-white/10 transition-colors ${className}`}
        role="radiogroup"
        aria-label="Theme selection"
      >
        <button
          type="button"
          role="radio"
          aria-checked={theme === 'light'}
          onClick={() => setTheme('light')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            theme === 'light'
              ? 'bg-white text-[#0F172A] shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          <Sun className="w-3.5 h-3.5 text-amber-500" />
          <span>Light</span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={theme === 'midnight'}
          onClick={() => setTheme('midnight')}
          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
            theme === 'midnight'
              ? 'bg-[#0F172A] text-teal-400 shadow-xs border border-teal-500/30'
              : 'text-slate-600 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
          }`}
        >
          <Moon className="w-3.5 h-3.5 text-teal-400" />
          <span>Midnight</span>
        </button>
      </div>
    );
  }

  if (variant === 'inline') {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        className={`flex items-center justify-between w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1E293B] hover:border-teal-500 dark:hover:border-teal-400 transition-all cursor-pointer text-left ${className}`}
        aria-label={`Current theme is ${theme}. Click to switch to ${isMidnight ? 'light' : 'midnight'} theme`}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-50 dark:bg-teal-950/60 flex items-center justify-center text-teal-600 dark:text-teal-400">
            {isMidnight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-500" />}
          </div>
          <div>
            <div className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
              Theme: {isMidnight ? 'Midnight Theme' : 'Light Theme'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {isMidnight ? 'Dark slate/black background + white text + teal glowing accents' : 'White background + dark slate text + teal accents'}
            </div>
          </div>
        </div>

        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[#0F172A] dark:text-teal-300">
          Switch
        </span>
      </button>
    );
  }

  // Compact variant for Navbar header
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.92 }}
      onClick={toggleTheme}
      className={`relative inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F8FAFC] hover:text-teal-600 dark:hover:text-teal-400 hover:border-teal-500/40 transition-colors cursor-pointer shadow-2xs ${className}`}
      aria-label={isMidnight ? 'Switch to Light theme' : 'Switch to Midnight dark theme'}
      title={isMidnight ? 'Switch to Light theme' : 'Switch to Midnight theme'}
    >
      <motion.div
        key={theme}
        initial={{ rotate: -45, scale: 0.7, opacity: 0 }}
        animate={{ rotate: 0, scale: 1, opacity: 1 }}
        exit={{ rotate: 45, scale: 0.7, opacity: 0 }}
        transition={{ duration: 0.25, ease: 'easeOut' }}
        className="flex items-center justify-center"
      >
        {isMidnight ? (
          <Sun className="w-4 h-4 text-amber-400" />
        ) : (
          <Moon className="w-4 h-4 text-teal-600" />
        )}
      </motion.div>
    </motion.button>
  );
};

import { useEffect } from 'react';

interface ShortcutHandlers {
  onOpenSearch: () => void;
  onCloseAllModals: () => void;
  onToggleShortcutsModal: () => void;
  onToggleTheme: () => void;
  onScrollToServices: () => void;
  onScrollToContact: () => void;
  onScrollToWorkspace: () => void;
  onScrollToImpact: () => void;
  onScrollToTop: () => void;
}

export function useGlobalShortcuts({
  onOpenSearch,
  onCloseAllModals,
  onToggleShortcutsModal,
  onToggleTheme,
  onScrollToServices,
  onScrollToContact,
  onScrollToWorkspace,
  onScrollToImpact,
  onScrollToTop,
}: ShortcutHandlers) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputActive =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      // Escape: Always active, even inside input (blurs input and closes modals)
      if (e.key === 'Escape') {
        if (isInputActive && target) {
          target.blur();
        }
        onCloseAllModals();
        return;
      }

      // Cmd+K or Ctrl+K: Universal quick search / command palette trigger
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        onOpenSearch();
        return;
      }

      // All remaining shortcuts must only fire if NOT currently typing in a form input
      if (isInputActive) {
        return;
      }

      // '/' to focus search / open site directory
      if (e.key === '/') {
        e.preventDefault();
        onOpenSearch();
        return;
      }

      // '?' or 'Shift + /' to open keyboard shortcuts cheatsheet
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        onToggleShortcutsModal();
        return;
      }

      // 't' or 'T' to toggle theme (Light <-> Midnight)
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        onToggleTheme();
        return;
      }

      // 's' or 'S' to scroll to Services
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        onScrollToServices();
        return;
      }

      // 'b' or 'B' to scroll to Booking / Contact
      if (e.key === 'b' || e.key === 'B') {
        e.preventDefault();
        onScrollToContact();
        return;
      }

      // 'w' or 'W' to scroll to Workspace
      if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        onScrollToWorkspace();
        return;
      }

      // 'i' or 'I' to scroll to Key Impact
      if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        onScrollToImpact();
        return;
      }

      // 'h' or 'H' to scroll to Top
      if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        onScrollToTop();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    onOpenSearch,
    onCloseAllModals,
    onToggleShortcutsModal,
    onToggleTheme,
    onScrollToServices,
    onScrollToContact,
    onScrollToWorkspace,
    onScrollToImpact,
    onScrollToTop,
  ]);
}

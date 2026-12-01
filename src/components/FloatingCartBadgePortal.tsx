import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export interface FloatingBadgeEventDetail {
  x: number;
  y: number;
  label?: string;
  code?: string;
}

interface FlyingItem {
  id: string;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  label: string;
}

export const FloatingCartBadgePortal: React.FC = () => {
  const [flyingItems, setFlyingItems] = useState<FlyingItem[]>([]);

  useEffect(() => {
    const handleCartAdd = (event: CustomEvent<FloatingBadgeEventDetail>) => {
      const detail = event.detail;
      if (!detail) return;

      // Find top-right cart button in header
      const cartBtn = document.querySelector('[aria-label*="Shopping cart containing"]') ||
                      document.querySelector('button[title*="Shopping Cart"]') ||
                      document.querySelector('.fixed.bottom-6.right-20 button');

      let targetX = window.innerWidth - 80;
      let targetY = 35;

      if (cartBtn) {
        const rect = cartBtn.getBoundingClientRect();
        targetX = rect.left + rect.width / 2;
        targetY = rect.top + rect.height / 2;
      }

      const newItem: FlyingItem = {
        id: `flying-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        startX: detail.x || window.innerWidth / 2,
        startY: detail.y || window.innerHeight / 2,
        targetX,
        targetY,
        label: detail.label || '+1',
      };

      setFlyingItems((prev) => [...prev, newItem]);

      // Remove after animation completes (750ms)
      setTimeout(() => {
        setFlyingItems((prev) => prev.filter((item) => item.id !== newItem.id));
        
        // Trigger cart icon bounce
        const targetIcon = document.querySelector('.cart-icon-target') || cartBtn;
        if (targetIcon) {
          targetIcon.classList.remove('cart-bump-animate');
          void (targetIcon as HTMLElement).offsetWidth; // trigger reflow
          targetIcon.classList.add('cart-bump-animate');
        }
      }, 750);
    };

    window.addEventListener('novo-cart-add' as any, handleCartAdd as EventListener);
    return () => {
      window.removeEventListener('novo-cart-add' as any, handleCartAdd as EventListener);
    };
  }, []);

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      <AnimatePresence>
        {flyingItems.map((item) => (
          <motion.div
            key={item.id}
            initial={{
              position: 'fixed',
              left: item.startX,
              top: item.startY,
              scale: 0.6,
              opacity: 0,
            }}
            animate={{
              left: [item.startX, (item.startX + item.targetX) / 2 - 30, item.targetX],
              top: [item.startY, Math.min(item.startY, item.targetY) - 60, item.targetY],
              scale: [0.6, 1.3, 0.4],
              opacity: [0, 1, 0.9, 0],
            }}
            exit={{ opacity: 0 }}
            transition={{
              duration: 0.7,
              ease: [0.16, 1, 0.3, 1],
            }}
            className="fixed -translate-x-1/2 -translate-y-1/2 flex items-center justify-center font-mono font-black text-xs text-white bg-gradient-to-tr from-[#0D9488] to-[#14B8A6] px-2.5 py-1 rounded-full shadow-[0_0_20px_rgba(13,148,136,0.9)] border-2 border-white pointer-events-none"
            style={{
              boxShadow: '0 0 15px #0D9488, 0 0 30px rgba(20, 184, 166, 0.7)',
            }}
          >
            {item.label}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};

// Global helper function to trigger the cart addition effect with coordinate math
export function dispatchCartAddAnimation(
  e?: React.MouseEvent | HTMLElement | null,
  label: string = '+1',
  code?: string
) {
  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;

  if (e) {
    if ('clientX' in e && typeof e.clientX === 'number') {
      x = e.clientX;
      y = e.clientY;
    } else if ('getBoundingClientRect' in e && typeof (e as HTMLElement).getBoundingClientRect === 'function') {
      const rect = (e as HTMLElement).getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
  }

  const event = new CustomEvent<FloatingBadgeEventDetail>('novo-cart-add', {
    detail: { x, y, label, code },
  });
  window.dispatchEvent(event);
}

import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { RotateCcw, X } from 'lucide-react';
import type { UndoActionSnapshot } from '../types/supply';

interface UndoToastProps {
  snapshot: UndoActionSnapshot | null;
  onUndo: () => void;
  onDismiss: () => void;
}

export const UndoToast: React.FC<UndoToastProps> = ({ snapshot, onUndo, onDismiss }) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {snapshot && (
        <motion.div
          key={snapshot.id}
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
          transition={{ duration: 0.18 }}
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 w-full max-w-sm bg-slate-900 text-white border border-slate-700 rounded-lg shadow-lg overflow-hidden"
        >
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <span className="text-xs font-medium truncate">{snapshot.label}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onUndo}
                className="px-2.5 py-1 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded inline-flex items-center gap-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Undo
              </button>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss undo notice"
                className="p-1 text-slate-300 hover:text-white rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
          {!prefersReducedMotion && (
            <motion.div
              key={`bar-${snapshot.id}`}
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: 5, ease: 'linear' }}
              className="h-0.5 bg-teal-400 origin-left"
            />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

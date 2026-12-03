import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-xl',
  showCloseButton = true,
  closeOnBackdrop = true
}) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {/* Outer: full-screen scroll container, modal aligned to top so tall content is never clipped */}
      <div className="fixed inset-0 z-50 flex items-start justify-center p-4 py-8 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeOnBackdrop ? onClose : undefined}
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.2 }}
          className={`relative w-full ${maxWidth} bg-white rounded-3xl shadow-2xl border border-slate-100 z-10 flex flex-col`}
        >
          {/* Header — pinned, never scrolled away */}
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between flex-shrink-0 rounded-t-3xl">
            <div>
              <h3 className="text-lg font-bold text-slate-900 leading-tight">{title}</h3>
              {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
            </div>
            {showCloseButton && (
              <button
                onClick={onClose}
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Body — scrolls internally when content is taller than 78vh */}
          <div className="p-6 overflow-y-auto max-h-[78vh] rounded-b-3xl">
            {children}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

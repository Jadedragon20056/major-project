import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export default function NotificationToast({ toast, onDismiss }) {
  if (!toast) return null;

  const { type = 'success', message, title } = toast;

  const typeConfig = {
    success: {
      bg: 'bg-emerald-950/95 border-emerald-800 text-emerald-200',
      icon: CheckCircle2,
      iconColor: 'text-emerald-400'
    },
    error: {
      bg: 'bg-rose-950/95 border-rose-800 text-rose-200',
      icon: AlertCircle,
      iconColor: 'text-rose-400'
    },
    warning: {
      bg: 'bg-amber-950/95 border-amber-800 text-amber-200',
      icon: AlertTriangle,
      iconColor: 'text-amber-400'
    },
    info: {
      bg: 'bg-slate-900/95 border-slate-700 text-slate-200',
      icon: Info,
      iconColor: 'text-teal-400'
    }
  };

  const config = typeConfig[type] || typeConfig.info;
  const Icon = config.icon;

  return (
    <AnimatePresence>
      <div className="fixed bottom-6 right-6 z-50 max-w-sm w-full pointer-events-auto">
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          className={`rounded-2xl p-4 border backdrop-blur-md shadow-2xl flex items-start gap-3 ${config.bg}`}
        >
          <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${config.iconColor}`} />
          <div className="flex-1 text-xs">
            {title && <h5 className="font-bold text-white text-sm leading-tight mb-0.5">{title}</h5>}
            <p className="leading-relaxed">{message}</p>
          </div>
          {onDismiss && (
            <button
              onClick={onDismiss}
              className="text-slate-400 hover:text-white p-1 rounded-lg transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { CheckCircle2, XCircle, Info, AlertTriangle, X } from "lucide-react";
import { clubScope } from "@/components/club/ClubRoot";
import { cn } from "@/lib/utils";

type ToastVariant = "success" | "error" | "info" | "warning";

interface ToastDefinition {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  duration: number;
  persistent?: boolean;
}

interface ToastContextValue {
  pushToast: (toast: { 
    title: string; 
    description?: string; 
    variant?: ToastVariant; 
    duration?: number;
    persistent?: boolean;
  }) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

/** The colour is in the round piece and in its icon; the words are always read on ink. The tones are the light cloths of DESIGN.md. */
const variantConfig = {
  success: { icon: CheckCircle2, tone: "bg-[#b8f36b]" },
  error: { icon: XCircle, tone: "bg-[#ffb8d0]" },
  warning: { icon: AlertTriangle, tone: "bg-[#ffd08a]" },
  info: { icon: Info, tone: "bg-[#bfe6ff]" },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastDefinition[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
    const timerId = timersRef.current.get(id);
    if (timerId) {
      clearTimeout(timerId);
      timersRef.current.delete(id);
    }
  }, []);

  const pushToast = useCallback(
    ({
      title,
      description,
      variant = "info",
      duration = 4000,
      persistent = false,
    }: {
      title: string;
      description?: string;
      variant?: ToastVariant;
      duration?: number;
      persistent?: boolean;
    }) => {
      const id = crypto.randomUUID();
      const toast: ToastDefinition = { id, title, description, variant, duration, persistent };
      setToasts((prev) => [...prev, toast]);

      if (!persistent && duration > 0) {
        const timerId = window.setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timerId);
      }
    },
    [dismissToast]
  );

  const value = useMemo(
    () => ({
      pushToast,
      dismissToast,
    }),
    [pushToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className={cn(clubScope, "pointer-events-none fixed inset-x-3 bottom-4 z-[2000] flex flex-col gap-3 !bg-transparent sm:left-auto sm:right-6 sm:bottom-6 sm:w-full sm:max-w-md")}>
        <ToastLiveRegion
          aria-live="polite"
          toasts={toasts.filter((t) => t.variant === "info" || t.variant === "success")}
          onDismiss={dismissToast}
        />
        <ToastLiveRegion
          aria-live="assertive"
          toasts={toasts.filter((t) => t.variant === "error" || t.variant === "warning")}
          onDismiss={dismissToast}
        />
      </div>
    </ToastContext.Provider>
  );
}

interface ToastLiveRegionProps {
  toasts: ToastDefinition[];
  onDismiss: (id: string) => void;
  "aria-live": "polite" | "assertive";
}

function ToastLiveRegion({ toasts, onDismiss, "aria-live": ariaLive }: ToastLiveRegionProps) {
  if (toasts.length === 0) return null;
  const role = ariaLive === "assertive" ? "alert" : "status";
  return (
    <div role={role} aria-live={ariaLive} aria-atomic="true" className="flex flex-col gap-3">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onDismiss }: { toast: ToastDefinition; onDismiss: (id: string) => void }) {
  const config = variantConfig[toast.variant];
  const Icon = config.icon;

  return (
    <div className="pointer-events-auto flex items-start gap-3 rounded-[20px] bg-club-ink py-3 pl-3.5 pr-1.5 text-club-bg shadow-[0_10px_30px_#0b0d2050] animate-in slide-in-from-bottom-4 [--club-focus:currentColor] motion-reduce:animate-none">
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#161a3a]", config.tone)}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 self-center text-base leading-snug">
        <p className="font-semibold">{toast.title}</p>
        {toast.description ? <p className="mt-0.5">{toast.description}</p> : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="-mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-full"
        aria-label="Cerrar aviso"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast debe usarse dentro de ToastProvider");
  }
  return context;
}


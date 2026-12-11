"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";

export type ToastTone = "success" | "danger" | "info";
interface ToastItem { id: number; tone: ToastTone; message: string }
const Ctx = createContext<(message: string, tone?: ToastTone) => void>(() => {});
export function useToast() { return useContext(Ctx); }

const toneCls: Record<ToastTone, string> = {
  success: "border-success bg-success-surface text-foreground",
  danger: "border-danger bg-danger-surface text-foreground",
  info: "border-info bg-info-surface text-foreground",
};
const ToneIcon = { success: CheckCircle2, danger: TriangleAlert, info: Info } as const;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback((message: string, tone: ToastTone = "success") => {
    const id = nextId.current++;
    setToasts((t) => [...t.slice(-3), { id, tone, message }]);
    setTimeout(() => dismiss(id), 5000);
  }, [dismiss]);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-[calc(8.75rem+env(safe-area-inset-bottom))] z-(--z-toast) flex flex-col items-center gap-2 md:bottom-24" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ToneIcon[t.tone];
          return (
            <div key={t.id} role={t.tone === "danger" ? "alert" : "status"}
              className={`animate-toast pointer-events-auto flex w-full max-w-[min(28rem,calc(100vw-2rem))] items-center gap-2.5 rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${toneCls[t.tone]}`}>
              <Icon size={18} aria-hidden className="flex-none" />
              <p className="min-w-0 flex-1 break-words">{t.message}</p>
              <button type="button" aria-label="Dismiss" onClick={() => dismiss(t.id)}
                className="grid min-h-11 min-w-11 flex-none place-items-center rounded-md hover:bg-background/50">
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

/**
 * Dismissible feedback banner for server-action redirects (?saved=1).
 * Cleans the flag from the URL so a refresh does not re-show it.
 */
export function FeedbackBanner({ show, message = "Saved.", tone = "success" }: {
  show?: string | boolean; message?: string; tone?: ToastTone;
}) {
  const [visible, setVisible] = useState(Boolean(show));
  useEffect(() => {
    if (!show) return;
    const url = new URL(window.location.href);
    if (url.searchParams.has("saved") || url.searchParams.has("msg")) {
      url.searchParams.delete("saved"); url.searchParams.delete("msg");
      window.history.replaceState(null, "", url.toString());
    }
  }, [show]);
  if (!visible) return null;
  const Icon = ToneIcon[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"}
      className={`animate-fade mb-4 flex items-center gap-2.5 rounded-xl border px-4 py-2 text-sm font-medium ${toneCls[tone]}`}>
      <Icon size={18} aria-hidden className="flex-none" />
      <p className="min-w-0 flex-1">{message}</p>
      <button type="button" aria-label="Dismiss" onClick={() => setVisible(false)}
        className="grid min-h-11 min-w-11 flex-none place-items-center rounded-md hover:bg-background/50">
        <X size={16} />
      </button>
    </div>
  );
}

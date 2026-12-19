import React, { useEffect, useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useIsFetching, useIsMutating } from "@tanstack/react-query";
import { Loader2, Bell, CheckCircle2, AlertCircle, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const TOAST_DISPLAY_DURATION = 4000;

export function ContextPill() {
  const isFetching = useIsFetching();
  const isMutating = useIsMutating();
  const [status, setStatus] = useState<"idle" | "syncing" | "notification" | "success" | "toast">("idle");
  const [message, setMessage] = useState("");
  const [subMessage, setSubMessage] = useState("");
  const [toastVariant, setToastVariant] = useState<"default" | "destructive" | null | undefined>(undefined);
  const { toasts, dismiss } = useToast();
  const processedToastIds = useRef<Set<string>>(new Set());
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unprocessedToast = toasts.find(t => !processedToastIds.current.has(t.id));

    if (unprocessedToast) {
      processedToastIds.current.add(unprocessedToast.id);

      setStatus("toast");
      setMessage(String(unprocessedToast.title || "Notification"));
      setSubMessage(String(unprocessedToast.description || ""));
      setToastVariant(unprocessedToast.variant);

      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);

      dismissTimerRef.current = setTimeout(() => {
        dismiss(unprocessedToast.id);
        setStatus("idle");
        setSubMessage("");
        setToastVariant(undefined);
      }, TOAST_DISPLAY_DURATION);
    }
  }, [toasts, dismiss]);

  useEffect(() => {
    if (status === "toast") return;

    if (isFetching > 0 || isMutating > 0) {
      setStatus("syncing");
      setMessage("Syncing...");
      setSubMessage("");
    } else if (status === "syncing") {
      setStatus("success");
      setMessage("Synced");

      const timer = setTimeout(() => {
        setStatus("idle");
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [isFetching, isMutating, status]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, []);

  const handleDismiss = useCallback(() => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    setStatus("idle");
    setSubMessage("");
    setToastVariant(undefined);
  }, []);

  const isDestructive = toastVariant === "destructive";

  return (
    <div className="flex items-center justify-center mx-2">
      <motion.div
        layout
        initial={{ borderRadius: 9999 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.3, ease: [0.2, 0, 0, 1] }}
        className={`relative items-center justify-center overflow-hidden rounded-full border-0 max-w-[calc(100vw-4rem)] shadow-sm transition-all duration-300 ease-md
          ${isDestructive && status === "toast"
            ? "bg-md-error-container text-md-on-error-container"
            : "bg-md-secondary-container text-md-on-secondary-container"
          }
          ${status === "idle"
            ? "hidden sm:inline-flex md:hidden lg:inline-flex px-4 py-1.5 pointer-events-none"
            : "inline-flex px-4 cursor-pointer pointer-events-auto hover:shadow-md active:scale-95"
          }
          ${status !== "idle" ? (subMessage ? "py-2" : "py-1.5") : ""}
        `}
        onClick={status !== "idle" ? handleDismiss : undefined}
      >
        <AnimatePresence mode="wait">
          {status === "idle" ? (
            <motion.div
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-2 whitespace-nowrap"
            >
              <span className="inline-block w-2 h-2 rounded-full bg-md-tertiary shrink-0" aria-hidden="true" />
              <span className="text-xs font-medium tracking-[0.01em]">Synced</span>
            </motion.div>
          ) : (
            <motion.div
              key={status + message}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-2 whitespace-nowrap"
            >
              {status === "syncing" && <Loader2 className="w-3.5 h-3.5 animate-spin text-md-primary shrink-0" />}
              {status === "success" && <CheckCircle2 className="w-3.5 h-3.5 text-md-primary shrink-0" />}
              {status === "notification" && (
                <div className="relative shrink-0">
                  <Bell className="w-3.5 h-3.5 text-md-primary" />
                  <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-md-tertiary rounded-full animate-pulse" />
                </div>
              )}
              {status === "toast" && (
                isDestructive ? (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <div className="relative shrink-0">
                    <Bell className="w-3.5 h-3.5 text-md-primary" />
                    <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-md-tertiary rounded-full animate-pulse" />
                  </div>
                )
              )}

              <div className="flex flex-col min-w-0">
                <span className="text-xs font-medium tracking-[0.01em] truncate max-w-[260px]">
                  {message}
                </span>
                {subMessage && (
                  <span className="text-[11px] opacity-80 truncate max-w-[260px]">
                    {subMessage}
                  </span>
                )}
              </div>

              {status === "toast" && (
                <X className="w-3.5 h-3.5 ml-1 shrink-0 opacity-70 hover:opacity-100 transition-opacity" />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

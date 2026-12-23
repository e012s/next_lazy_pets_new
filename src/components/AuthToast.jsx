"use client";

import { useEffect, useRef, useState } from "react";
import { consumeAuthFlash } from "@/context/SessionContext";

/**
 * Centered auth feedback (login / verification). HttpOnly-safe — message only.
 * @param {"light" | "dark"} variant — login (white page) vs verification (#212429)
 */
export function AuthToast({
  message,
  onDismiss,
  variant = "light",
  duration = 2800,
}) {
  const onDismissRef = useRef(onDismiss);
  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!message || duration <= 0) return undefined;
    const id = window.setTimeout(() => {
      onDismissRef.current?.();
    }, duration);
    return () => window.clearTimeout(id);
  }, [message, duration]);

  if (!message) return null;

  return (
    <button
      type="button"
      className={`auth-toast auth-toast--${variant}`}
      onClick={onDismiss}
      role="status"
      aria-live="polite"
    >
      {message}
    </button>
  );
}

/** Brief post-login API message on `(main)` routes. */
export function AuthFlashToast() {
  const [message, setMessage] = useState("");

  useEffect(() => {
    const flash = consumeAuthFlash();
    if (!flash) return undefined;
    const id = window.setTimeout(() => setMessage(flash), 0);
    return () => window.clearTimeout(id);
  }, []);

  return (
    <AuthToast
      message={message}
      onDismiss={() => setMessage("")}
      variant="light"
      duration={1400}
    />
  );
}

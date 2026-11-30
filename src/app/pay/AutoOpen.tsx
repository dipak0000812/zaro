"use client";
import { useEffect } from "react";

/** On a phone the UPI chooser opens by itself; on desktop nothing happens and the QR is shown. */
export default function AutoOpen({ uri }: { uri: string }) {
  useEffect(() => {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (!isMobile) return;
    const t = setTimeout(() => { window.location.href = uri; }, 400);
    return () => clearTimeout(t);
  }, [uri]);
  return null;
}

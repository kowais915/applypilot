"use client";
import { useEffect } from "react";

export function StartDownload({ url }: { url: string }) {
  useEffect(() => {
    const t = setTimeout(() => (window.location.href = url), 400);
    return () => clearTimeout(t);
  }, [url]);
  return null;
}

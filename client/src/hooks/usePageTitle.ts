import { useEffect } from "react";

const base = "EventRelay";

export function usePageTitle(section: string) {
  useEffect(() => {
    const prev = document.title;
    document.title = section ? `${section} · ${base}` : base;
    return () => {
      document.title = prev;
    };
  }, [section]);
}
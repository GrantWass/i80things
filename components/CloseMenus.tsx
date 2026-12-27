"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Header menus are plain <details>; close them once a link in one has been followed, or on a click elsewhere. */
export function CloseMenus() {
  const pathname = usePathname();

  useEffect(() => {
    const close = (event?: Event) => {
      const target = event?.target as HTMLElement | undefined;
      for (const menu of document.querySelectorAll<HTMLDetailsElement>("header details[open]")) {
        if (!target || !menu.contains(target) || target.closest("a")) menu.open = false;
      }
    };
    close();
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [pathname]);

  return null;
}

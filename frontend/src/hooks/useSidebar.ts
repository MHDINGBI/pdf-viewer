import { useRef, useEffect, useState } from "react";

const LS_KEY = "lastDocId";
const SIDEBAR_DEFAULT = 340;
const LS_SIDEBAR_W = "pdf-viewer:sidebar:w";

export function useLastDocId() {
  const [lastDocId, setLastDocId] = useState<string | null>(
    () => localStorage.getItem(LS_KEY)
  );
  return { lastDocId, setLastDocId };
}

/**
 * Sidebar state: open/close, width, tab selection, resizing.
 */
export function useSidebar() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(
    () => parseInt(localStorage.getItem(LS_SIDEBAR_W) ?? String(SIDEBAR_DEFAULT))
  );
  const sidebarWidthRef = useRef(sidebarWidth);
  useEffect(() => { sidebarWidthRef.current = sidebarWidth; }, [sidebarWidth]);

  return {
    sidebarOpen, setSidebarOpen,
    sidebarCollapsed, setSidebarCollapsed,
    sidebarWidth, setSidebarWidth,
    sidebarWidthRef,
  };
}

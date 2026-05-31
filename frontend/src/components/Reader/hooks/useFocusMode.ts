import { useState, useMemo, type RefObject } from "react";

interface Section {
  id: string;
  title: string;
  level: number;
}

interface OutlineNode {
  title: string;
  page?: number | null;
  children?: OutlineNode[];
}

interface UseFocusModeParams {
  contentRef: RefObject<HTMLDivElement | null>;
  sections: Section[];
  outline?: OutlineNode[];
  htmlContent: string | null;
  renderMode: "html" | "md";
  onFocusClear?: () => void;
  setBreadcrumb: (b: string) => void;
}

export function useFocusMode(params: UseFocusModeParams) {
  const { contentRef, sections, outline, htmlContent, renderMode, onFocusClear, setBreadcrumb } = params;

  const [focusSid, setFocusSid] = useState<string | null>(null);
  const [focusIdx, setFocusIdx] = useState(0);
  const [showMiniToc, setShowMiniToc] = useState(false);

  // Focus mode: hide all sections except the active one AND its sub-sections (FIX-070)
  const visibleHtml = useMemo(() => {
    const styles: string[] = [];
    if (!htmlContent) return htmlContent;

    if (focusSid) {
      const visibleSids: string[] = [focusSid];
      let descendantTitles: Set<string> | null = null;

      const n = (s: string) => s.trim().toLowerCase();
      const normalizedFocusTitle = n(sections[focusIdx]?.title ?? "");

      if (outline && outline.length > 0) {
        const collectDescendantTitles = (node: OutlineNode, set: Set<string>) => {
          const stripped = n(node.title.replace(/^\s*\d+(?:\.\d+)*\.?\s+/, ""));
          if (stripped) set.add(stripped);
          if (node.children) {
            for (const child of node.children) collectDescendantTitles(child, set);
          }
        };

        const searchOutline = (nodes: OutlineNode[]): Set<string> | null => {
          for (const node of nodes) {
            if (
              n(node.title) === normalizedFocusTitle ||
              n(node.title.replace(/^\s*\d+(?:\.\d+)*\.?\s+/, "")) === normalizedFocusTitle
            ) {
              const set = new Set<string>();
              collectDescendantTitles(node, set);
              return set;
            }
            if (node.children?.length) {
              const res = searchOutline(node.children);
              if (res) return res;
            }
          }
          return null;
        };

        descendantTitles = searchOutline(outline);
      }

      if (descendantTitles?.size) {
        for (let i = focusIdx + 1; i < sections.length; i++) {
          const titleNorm = n(sections[i].title);
          const strippedTitle = n(sections[i].title.replace(/^\s*\d+(?:\.\d+)*\.?\s+/, ""));
          if (descendantTitles.has(titleNorm) || (strippedTitle && descendantTitles.has(strippedTitle))) {
            visibleSids.push(sections[i].id);
          }
        }
      } else {
        for (let i = focusIdx + 1; i < sections.length; i++) {
          if (sections[i].level <= (sections[focusIdx]?.level ?? 1)) break;
          visibleSids.push(sections[i].id);
        }
      }

      styles.push(`section[data-sid]{display:none!important}`);
      const showList = visibleSids.map((sid) => `section[data-sid="${sid}"]`).join(",");
      styles.push(`${showList}{display:block!important}`);
    }
    return styles.length
      ? htmlContent + `<style>${styles.join("")}</style>`
      : htmlContent;
  }, [htmlContent, focusSid, focusIdx, sections, outline]);

  const goFocus = (idx: number) => {
    if (idx < 0 || idx >= sections.length) return;
    setFocusSid(sections[idx].id);
    setFocusIdx(idx);
    setBreadcrumb(sections[idx].title);
    contentRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const exitFocus = () => {
    const sid = sections[focusIdx]?.id;
    setFocusSid(null);
    onFocusClear?.();
    setTimeout(() => {
      const el = contentRef.current?.querySelector(`[data-sid="${sid}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const currentSection = sections.find((s) => s.id === focusSid);
  const inFocus = focusSid !== null && renderMode === "html";

  return {
    focusSid, setFocusSid,
    focusIdx, setFocusIdx,
    showMiniToc, setShowMiniToc,
    visibleHtml,
    currentSection,
    inFocus,
    goFocus,
    exitFocus,
  };
}

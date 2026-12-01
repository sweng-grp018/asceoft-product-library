"use client";

import { useRef, useState } from "react";
import { GripVertical } from "lucide-react";
import { useSidebar } from "@/components/ui/sidebar";
import {
  clampSidebarWidth,
  sidebarWidthCookie,
  sidebarWidthMax,
  sidebarWidthMin,
} from "./sidebar-preferences";

function saveWidth(width: number) {
  document.cookie = `${sidebarWidthCookie}=${width}; path=/; max-age=31536000; SameSite=Lax`;
}

export function WorkspaceSidebarDivider({ initialWidth }: { initialWidth: number }) {
  const { isMobile, open } = useSidebar();
  const [width, setWidth] = useState(initialWidth);
  const drag = useRef<{ x: number; start: number; width: number; wrapper: HTMLElement } | null>(
    null,
  );

  if (isMobile || !open) return null;

  function resize(wrapper: HTMLElement, width: number) {
    const next = clampSidebarWidth(width);
    wrapper.style.setProperty("--sidebar-width", `${next}px`);
    setWidth(next);
    return next;
  }

  function stopDragging() {
    if (!drag.current) return;
    drag.current.wrapper.removeAttribute("data-sidebar-resizing");
    saveWidth(drag.current.width);
    drag.current = null;
  }

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label="Resize navigation"
      aria-orientation="vertical"
      aria-controls="workspace-navigation"
      aria-valuemin={sidebarWidthMin}
      aria-valuemax={sidebarWidthMax}
      aria-valuenow={width}
      className="group/divider absolute inset-y-0 -right-2 z-20 hidden w-4 touch-none cursor-col-resize items-center justify-center outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 hover:after:bg-sidebar-ring focus-visible:after:bg-sidebar-ring md:flex"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        const wrapper = event.currentTarget.closest<HTMLElement>('[data-slot="sidebar-wrapper"]');
        if (!wrapper) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        wrapper.setAttribute("data-sidebar-resizing", "");
        drag.current = { x: event.clientX, start: width, width, wrapper };
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        const { start, x, wrapper } = drag.current;
        drag.current.width = resize(wrapper, start + event.clientX - x);
      }}
      onLostPointerCapture={stopDragging}
      onKeyDown={(event) => {
        const nextWidth = {
          ArrowLeft: width - 16,
          ArrowRight: width + 16,
          Home: sidebarWidthMin,
          End: sidebarWidthMax,
        }[event.key];
        const wrapper = event.currentTarget.closest<HTMLElement>('[data-slot="sidebar-wrapper"]');
        if (nextWidth === undefined || !wrapper) return;
        event.preventDefault();
        saveWidth(resize(wrapper, nextWidth));
      }}
    >
      <span className="relative z-10 rounded border border-sidebar-border bg-sidebar px-0.5 py-1 text-sidebar-foreground group-hover/divider:border-sidebar-ring group-focus-visible/divider:border-sidebar-ring">
        <GripVertical aria-hidden className="size-3" />
      </span>
    </div>
  );
}

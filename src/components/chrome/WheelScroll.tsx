"use client";

import { useEffect } from "react";
import { isMouseWheel } from "@/lib/scrollInput";

const scrollResponse = 0.026;

type Glide = {
  node: Element;
  href: string;
  direction: number;
  goal: number;
  position: number;
  velocity: number;
  lastFrame: number;
  lastScrollTop: number;
};

function scrollContainer(target: EventTarget | null) {
  const root = document.documentElement;
  if (!(target instanceof Element)) return null;
  if (target.closest("select, textarea, input, [contenteditable='true']")) return null;

  for (let node: Element | null = target; node && node !== root; node = node.parentElement) {
    if (node.scrollHeight - node.clientHeight > 1 && /^(auto|scroll)$/.test(getComputedStyle(node).overflowY)) return node;
    if (node.matches("dialog, [role='dialog']")) return null;
  }

  if (root.matches(".is-overlay, [data-preloader=active], :has(dialog[open], .shelf[data-mode=wheel])")) return null;
  return document.scrollingElement;
}

export function WheelScroll() {
  useEffect(() => {
    const motion = window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)");
    const listeners = new AbortController();
    const { signal } = listeners;
    let frame = 0;
    let active: Glide | null = null;

    const cancel = () => {
      cancelAnimationFrame(frame);
      active = null;
    };

    const advance = (now: number) => {
      const glide = active;
      if (!glide) return;
      const { node, goal, velocity } = glide;
      if (!node.isConnected || location.href !== glide.href || Math.abs(node.scrollTop - glide.lastScrollTop) > 1 || !motion.matches) {
        cancel();
        return;
      }

      const elapsed = Math.max(0, now - glide.lastFrame);
      glide.lastFrame += elapsed;
      const displacement = glide.position - goal;
      const decay = Math.exp(-scrollResponse * elapsed);
      const momentum = (velocity + scrollResponse * displacement) * elapsed;
      glide.position = goal + (displacement + momentum) * decay;
      glide.velocity = (velocity - scrollResponse * momentum) * decay;

      const settled = Math.abs(glide.position - goal) < 0.5 && Math.abs(glide.velocity) < 0.02;
      node.scrollTo({ top: settled ? goal : glide.position, behavior: "instant" });
      glide.lastScrollTop = node.scrollTop;
      if (settled) active = null;
      else frame = requestAnimationFrame(advance);
    };

    const onWheel = (event: WheelEvent) => {
      const mode = event.deltaMode;
      const { deltaX, deltaY } = event;
      if (!motion.matches || event.defaultPrevented || !event.cancelable || event.ctrlKey || event.metaKey ||
          event.shiftKey || event.altKey || !deltaY || Math.abs(deltaX) >= Math.abs(deltaY) || !isMouseWheel(event, deltaY)) {
        cancel();
        return;
      }

      const node = scrollContainer(event.target);
      if (!node) { cancel(); return; }
      const from = node.scrollTop;
      const direction = Math.sign(deltaY);
      const max = Math.max(0, node.scrollHeight - node.clientHeight);
      const amount = deltaY * (mode === WheelEvent.DOM_DELTA_LINE ? 16 : mode === WheelEvent.DOM_DELTA_PAGE ? node.clientHeight : 1);
      const current = active?.node === node && active.href === location.href && Math.abs(active.lastScrollTop - from) <= 1 ? active : null;
      const base = current?.direction === direction ? current.goal : from;
      const goal = Math.max(0, Math.min(max, base + amount));
      if (Math.abs(goal - from) < 1) { cancel(); return; }

      event.preventDefault();
      if (current && current.direction === direction) {
        current.goal = goal;
        return;
      }

      cancel();
      active = { node, goal, direction, href: location.href, position: from, velocity: 0, lastFrame: performance.now(), lastScrollTop: from };
      frame = requestAnimationFrame(advance);
    };

    window.addEventListener("wheel", onWheel, { passive: false, signal });
    window.addEventListener("pointerdown", cancel, { passive: true, signal });
    window.addEventListener("keydown", cancel, { signal });
    return () => { listeners.abort(); cancel(); };
  }, []);

  return null;
}

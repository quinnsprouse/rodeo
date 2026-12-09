import { useState, useSyncExternalStore } from "react";

const readingLine = 160;

function atPageBottom() {
  return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
}

function onScreen(id: string) {
  const top = document.getElementById(id)?.getBoundingClientRect().top;
  return top !== undefined && top >= 0 && top < window.innerHeight;
}

function sectionBeingRead(ids: readonly string[]) {
  if (atPageBottom()) {
    const linked = window.location.hash.slice(1);
    return ids.includes(linked) && onScreen(linked) ? linked : ids.at(-1);
  }
  const passed = ids.filter(
    (id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= readingLine,
  );
  return passed.at(-1) ?? ids[0];
}

function createActiveSection(ids: readonly string[]) {
  let active = ids[0];

  function subscribe(onChange: () => void) {
    let frame = 0;
    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const next = sectionBeingRead(ids);
        if (next === active) return;
        active = next;
        onChange();
      });
    }

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }

  return { subscribe, getSnapshot: () => active };
}

export function useActiveSection(ids: readonly string[]) {
  const [sections] = useState(() => createActiveSection(ids));
  return useSyncExternalStore(sections.subscribe, sections.getSnapshot, sections.getSnapshot);
}

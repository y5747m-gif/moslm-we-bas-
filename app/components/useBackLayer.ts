"use client";

// زر الرجوع (أندرويد والمتصفح) يغلق الطبقة المفتوحة بدل الخروج من التطبيق.
import { useEffect, useRef } from "react";

const layers: Array<() => void> = [];
let ignored = 0;
let dropping = 0;
let listening = false;

function onPopState() {
  if (ignored > 0) {
    ignored -= 1;
    return;
  }
  layers.pop()?.();
}

/** أغلقت الواجهة طبقةً بنفسها: أزل مدخلها من السجل (دفعة واحدة). */
function dropEntry() {
  dropping += 1;
  if (dropping > 1) return;
  queueMicrotask(() => {
    const count = dropping;
    dropping = 0;
    ignored += 1;
    history.go(-count);
  });
}

export function useBackLayer(active: boolean, close: () => void) {
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  useEffect(() => {
    if (!active) return;
    if (!listening) {
      window.addEventListener("popstate", onPopState);
      listening = true;
    }
    const layer = () => closeRef.current();
    layers.push(layer);
    history.pushState({ hatsallyLayer: layers.length }, "");
    return () => {
      const i = layers.indexOf(layer);
      if (i === -1) return; // أُغلقت بزر الرجوع
      layers.splice(i, 1);
      dropEntry();
    };
  }, [active]);
}

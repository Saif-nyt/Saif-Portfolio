"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";

const SPARK_COLORS = ["#63f5e7", "#37d6c5", "#e6bf6a", "#a3d9d6", "#f2f5ef"];
const MAX_SPARKS = 48;

interface Spark {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: string;
  size: number;
  duration: number;
}

/** Arcade-style hit sparks, rendered in React's tree rather than injected into document.body. */
export function SparkBurst() {
  const [sparks, setSparks] = useState<Spark[]>([]);
  const nextId = useRef(0);

  const removeSpark = useCallback((id: number) => {
    setSparks((current) => current.filter((spark) => spark.id !== id));
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      if (!target.closest("a, button, [role='button']")) return;

      const count = 7 + Math.floor(Math.random() * 4);
      const burst = Array.from({ length: count }, (_, index) => {
        const angle = (Math.PI * 2 * index) / count + (Math.random() - 0.5) * 0.7;
        const distance = 26 + Math.random() * 44;
        return {
          x: event.clientX,
          y: event.clientY,
          dx: Math.round(Math.cos(angle) * distance),
          dy: Math.round(Math.sin(angle) * distance),
          color: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
          size: 4 + Math.random() * 5,
          duration: 0.45 + Math.random() * 0.35,
        };
      });

      const firstId = nextId.current;
      nextId.current += count;
      const newSparks = burst.map((spark, index) => ({ ...spark, id: firstId + index }));
      setSparks((existing) => [...existing, ...newSparks].slice(-MAX_SPARKS));
    };

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return (
    <div className="spark-layer" aria-hidden="true">
      {sparks.map((spark) => (
        <span
          key={spark.id}
          className="spark"
          style={{
            left: spark.x,
            top: spark.y,
            "--dx": `${spark.dx}px`,
            "--dy": `${spark.dy}px`,
            "--c": spark.color,
            "--s": `${spark.size}px`,
            "--sd": `${spark.duration}s`,
          } as CSSProperties}
          onAnimationEnd={() => removeSpark(spark.id)}
        />
      ))}
    </div>
  );
}

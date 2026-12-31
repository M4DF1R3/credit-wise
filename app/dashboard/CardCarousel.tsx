"use client";

import { useRef, useState } from "react";
import { Icon } from "@/app/components/Icon";

/** How far a finger has to move sideways to count as a swipe, in pixels. */
const SWIPE = 40;

/** One card at a time, with arrows and a dot for each. Swiping works too. */
export default function CardCarousel({ items }: { items: readonly { id: string; label: string; content: React.ReactNode }[] }) {
  const [index, setIndex] = useState(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const step = (by: number) => setIndex((i) => (i + by + items.length) % items.length);
  const many = items.length > 1;

  return (
    <div
      onTouchStart={(e) => {
        touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        const from = touch.current;
        touch.current = null;
        if (!from || !many) return;
        const dx = e.changedTouches[0].clientX - from.x;
        const dy = e.changedTouches[0].clientY - from.y;
        if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
      }}
    >
      {items.map((item, i) => (
        <div key={item.id} className="carousel-item" hidden={i !== index}>
          {item.content}
        </div>
      ))}
      {many && (
        <div className="carousel-nav" role="group" aria-label="Choose a card">
          <button type="button" className="icon-button" aria-label="Previous card" onClick={() => step(-1)}>
            <Icon name="chevronLeft" size={16} />
          </button>
          <div className="carousel-dots">
            {items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                aria-current={i === index ? "true" : undefined}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          <button type="button" className="icon-button" aria-label="Next card" onClick={() => step(1)}>
            <Icon name="chevronRight" size={16} />
          </button>
          <span className="visually-hidden" role="status">
            {items[index].label}, card {index + 1} of {items.length}
          </span>
        </div>
      )}
    </div>
  );
}

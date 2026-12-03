import { useRef, type KeyboardEvent } from "react";

interface SegmentedProps<T extends string | number> {
  label: string;
  options: readonly { value: T; text: string }[];
  value: T;
  onChange: (value: T) => void;
}

/**
 * A radio group drawn as joined buttons. Follows the ARIA radio-group pattern:
 * one Tab stop for the group, arrow keys (and Home/End) move and select.
 */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: SegmentedProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const last = options.length - 1;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = selectedIndex === last ? 0 : selectedIndex + 1;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = selectedIndex === 0 ? last : selectedIndex - 1;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = last;
    if (next === null) return;
    e.preventDefault();
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div className="segmented" role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
      {options.map((o, i) => {
        const on = i === selectedIndex;
        return (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            className={on ? "segmented-item is-on" : "segmented-item"}
            onClick={() => onChange(o.value)}
          >
            {o.text}
          </button>
        );
      })}
    </div>
  );
}

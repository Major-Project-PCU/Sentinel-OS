export type SortDir = "asc" | "desc";

export interface Column<K extends string> {
  key: K;
  label: string;
  numeric?: boolean;
}

interface SortHeaderProps<K extends string> {
  columns: Column<K>[];
  sortKey: K;
  sortDir: SortDir;
  onSort: (key: K) => void;
}

/** Table header whose cells sort the column and announce the order to screen readers. */
export function SortHeader<K extends string>({ columns, sortKey, sortDir, onSort }: SortHeaderProps<K>) {
  return (
    <thead>
      <tr>
        {columns.map((c) => {
          const active = c.key === sortKey;
          return (
            <th
              key={c.key}
              className={c.numeric ? "is-numeric" : undefined}
              aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
            >
              <button type="button" onClick={() => onSort(c.key)}>
                {c.label}
                <span className="sort-mark" aria-hidden>
                  {active ? (sortDir === "asc" ? "↑" : "↓") : ""}
                </span>
              </button>
            </th>
          );
        })}
      </tr>
    </thead>
  );
}

/** Same column toggles direction; a new column starts in its natural order. */
export function nextSort<K extends string>(
  current: { key: K; dir: SortDir },
  clicked: K,
  naturalDir: (key: K) => SortDir,
): { key: K; dir: SortDir } {
  if (clicked === current.key) return { key: clicked, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key: clicked, dir: naturalDir(clicked) };
}

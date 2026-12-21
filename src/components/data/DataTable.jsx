import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Inbox,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";
import "./datatable.css";

const OPSI_PER_HALAMAN = [12, 25, 50, 100];

/**
 * Daftar nomor halaman + elipsis ("…") agar paginasi ratusan halaman tidak meluber.
 * Contoh: [1, "…", 4, 5, 6, "…", 80].
 */
export function halamanTerlihat(current, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const hasil = [1];
  const awal = Math.max(2, current - 1);
  const akhir = Math.min(pages - 1, current + 1);
  if (awal > 2) hasil.push("…");
  for (let n = awal; n <= akhir; n += 1) hasil.push(n);
  if (akhir < pages - 1) hasil.push("…");
  hasil.push(pages);
  return hasil;
}

function unduhCsv(nama, baris, kolom) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = kolom.map((c) => esc(c.label)).join(";");
  const body = baris
    .map((r) => kolom.map((c) => esc(c.value(r))).join(";"))
    .join("\n");
  const blob = new Blob([`\uFEFF${head}\n${body}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${nama}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function DataTable({
  title,
  meta,
  filters = [],
  activeFilter = "all",
  onFilterChange,
  search,
  onSearchChange,
  searchPlaceholder = "Cari…",
  columns,
  rows = [],
  getRowId = (r) => r.id,
  onRowClick,
  rowWarning,
  rowDanger,
  exportColumns,
  exportName = "data",
  loading = false,
  emptyTitle = "Belum ada data",
  emptyText = "",
  actions,
  /** (terpilih, bersihkan) => tombol aksi massal tambahan di bilah pilihan */
  bulkActions,
}) {
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState("asc");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(12);
  const [picked, setPicked] = useState({});

  const urut = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col) return rows;
    const nilai = (r) => (col.sortValue ? col.sortValue(r) : r[col.key]);
    return [...rows].sort((a, b) => {
      const av = nilai(a);
      const bv = nilai(b);
      if (av === null || av === undefined || av === "") return 1;
      if (bv === null || bv === undefined || bv === "") return -1;
      const cmp =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv), "id");
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [rows, sortKey, sortDir, columns]);

  const total = urut.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const current = Math.min(page, pages);
  const mulai = (current - 1) * perPage;
  const slice = urut.slice(mulai, mulai + perPage);
  const nomorHalaman = useMemo(
    () => halamanTerlihat(current, pages),
    [current, pages],
  );

  const terpilih = rows.filter((r) => picked[getRowId(r)]);
  const semuaHalamanTerpilih =
    slice.length > 0 && slice.every((r) => picked[getRowId(r)]);

  function toggleSemua() {
    const next = { ...picked };
    if (semuaHalamanTerpilih) {
      slice.forEach((r) => delete next[getRowId(r)]);
    } else {
      slice.forEach((r) => {
        next[getRowId(r)] = true;
      });
    }
    setPicked(next);
  }

  function toggleSatu(id) {
    setPicked((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  }

  function ekspor(daftar) {
    const kolom =
      exportColumns ||
      columns.map((c) => ({
        label: c.header,
        value: c.exportValue || ((r) => r[c.key] ?? ""),
      }));
    unduhCsv(exportName, daftar, kolom);
  }

  function gantiSort(key) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(1);
  }

  return (
    <div className="dt-card">
      <div className="dt-top">
        <div className="dt-titlewrap">
          <h2 className="dt-title">{title}</h2>
          {meta ? <p className="dt-meta">{meta}</p> : null}
        </div>
        <div className="dt-tools">
          {onSearchChange ? (
            <label className="dt-search">
              <Search aria-hidden="true" />
              <input
                type="search"
                value={search || ""}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setPage(1);
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
              />
            </label>
          ) : null}
          {actions}
          <button
            type="button"
            className="dt-export"
            onClick={() => ekspor(urut)}
          >
            <span>
              <Download aria-hidden="true" />
              Ekspor CSV
            </span>
          </button>
        </div>
      </div>

      {filters.length ? (
        <div className="dt-filters" role="group" aria-label="Filter">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              className="dt-fpill"
              aria-pressed={activeFilter === f.key}
              onClick={() => {
                onFilterChange?.(f.key);
                setPage(1);
              }}
            >
              <span className="dt-fpill-dot" aria-hidden="true" />
              <span className="dt-fpill-name">{f.label}</span>
              <span className="dt-fpill-n">{f.count ?? 0}</span>
            </button>
          ))}
        </div>
      ) : null}

      {terpilih.length ? (
        <div className="dt-bulk">
          <span className="dt-bulk-n">{terpilih.length} baris dipilih</span>
          <button
            type="button"
            className="dt-bulk-clear"
            onClick={() => setPicked({})}
          >
            Bersihkan
          </button>
          {bulkActions ? bulkActions(terpilih, () => setPicked({})) : null}
          <button
            type="button"
            className="dt-export"
            onClick={() => ekspor(terpilih)}
          >
            <span>
              <Download aria-hidden="true" />
              Ekspor terpilih
            </span>
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="dt-skel" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} />
          ))}
        </div>
      ) : total === 0 ? (
        <div className="dt-empty">
          <span className="dt-empty-ico">
            <Inbox />
          </span>
          <p className="dt-empty-t">{emptyTitle}</p>
          {emptyText ? <p className="dt-empty-p">{emptyText}</p> : null}
        </div>
      ) : (
        <div className="dt-scroll">
          <table className="dt-table">
            <thead>
              <tr>
                <th className="dt-th" style={{ width: 36 }}>
                  <label className="dt-check">
                    <input
                      type="checkbox"
                      checked={semuaHalamanTerpilih}
                      onChange={toggleSemua}
                      aria-label="Pilih semua baris di halaman ini"
                    />
                  </label>
                </th>
                {columns.map((c) => {
                  const sorted = sortKey === c.key;
                  const align =
                    c.align === "right"
                      ? "dt-cell-right"
                      : c.align === "center"
                        ? "dt-cell-center"
                        : "";
                  return (
                    <th
                      key={c.key}
                      className={cn("dt-th", align, c.className)}
                      style={c.width ? { width: c.width } : undefined}
                      aria-sort={
                        sorted
                          ? sortDir === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      {c.sortable ? (
                        <button type="button" onClick={() => gantiSort(c.key)}>
                          {c.header}
                          <ChevronDown className="dt-sort-ind" />
                        </button>
                      ) : (
                        <span className="dt-th-static">{c.header}</span>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {slice.map((row) => {
                const id = getRowId(row);
                return (
                  <tr
                    key={id}
                    className="dt-row"
                    data-picked={picked[id] ? "1" : "0"}
                    data-clickable={onRowClick ? "1" : "0"}
                    data-warn={rowWarning?.(row) ? "1" : "0"}
                    data-danger={rowDanger?.(row) ? "1" : "0"}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                  >
                    <td onClick={(e) => e.stopPropagation()}>
                      <label className="dt-check">
                        <input
                          type="checkbox"
                          checked={!!picked[id]}
                          onChange={() => toggleSatu(id)}
                          aria-label="Pilih baris"
                        />
                      </label>
                    </td>
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={cn(
                          c.align === "right" && "dt-cell-right",
                          c.align === "center" && "dt-cell-center",
                          c.numeric && "dt-mono",
                          c.className,
                        )}
                      >
                        {c.render ? c.render(row) : (row[c.key] ?? "—")}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {total > 0 && !loading ? (
        <div className="dt-foot">
          <span className="dt-range">
            Menampilkan {mulai + 1}–{mulai + slice.length} dari {total}
          </span>
          <label className="dt-perpage">
            <span>Baris</span>
            <select
              value={perPage}
              onChange={(e) => {
                setPerPage(Number(e.target.value));
                setPage(1);
              }}
              aria-label="Jumlah baris per halaman"
            >
              {OPSI_PER_HALAMAN.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <div className="dt-pager">
            <button
              type="button"
              className="dt-page"
              disabled={current <= 1}
              onClick={() => setPage(current - 1)}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft />
            </button>
            {nomorHalaman.map((item, idx) =>
              item === "…" ? (
                <span
                  key={`el-${idx}`}
                  className="dt-ellipsis"
                  aria-hidden="true"
                >
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  className="dt-page"
                  aria-current={item === current ? "page" : undefined}
                  onClick={() => setPage(item)}
                >
                  {item}
                </button>
              ),
            )}
            <button
              type="button"
              className="dt-page"
              disabled={current >= pages}
              onClick={() => setPage(current + 1)}
              aria-label="Halaman berikutnya"
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

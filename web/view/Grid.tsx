import { useEffect, useMemo, useState } from "react";
import type { Table, Data } from "../core/types";
import { nfmt } from "../core/types";
import { keepColumns } from "../core/math";
import { tableCsv } from "../core/csv";
import { download } from "../core/io";

export function Grid({ block: b, data }: { block: Table; data: Data }) {
  const t = useMemo(() => keepColumns(data, b.columns), [data, b.columns]);
  const [page, turn] = useState(0);
  useEffect(() => turn(0), [t, b.size]);
  const n = t.rows.length,
    last = Math.ceil(n / b.size) - 1;
  const current = Math.max(0, Math.min(page, last)),
    start = current * b.size;
  return (
    <section className="ch-table">
      <div className="ch-table-title">
        <h2>{b.title}</h2>
        {b.download && (
          <button
            className="ch-btn"
            type="button"
            disabled={!n}
            data-csv={b.id}
            onClick={() => download("data-" + b.id + ".csv", tableCsv(t), "text/csv;charset=UTF-8")}
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              fill="none"
              viewBox="0 0 16 16"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M8 2v8m-3-3 3 3 3-3M2 10v3h12v-3" />
            </svg>
            선택한 행 CSV
          </button>
        )}
      </div>
      {n ? (
        <>
          <div className="ch-scroll" role="region" aria-label={b.title} tabIndex={0}>
            <table aria-label={b.title}>
              <thead>
                <tr>
                  {b.columns.map((k) => (
                    <th key={k} scope="col">
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.slice(start, start + b.size).map((r, i) => (
                  <tr key={i}>
                    {r.map((v, j) => (
                      <td key={j}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ch-pager">
            <span role="status">
              {nfmt(start + 1)}–{nfmt(Math.min(start + b.size, n))} / {nfmt(n)}행
            </span>
            {last > 0 && (
              <div>
                <button
                  className="ch-btn"
                  type="button"
                  disabled={!current}
                  onClick={() => turn(current - 1)}
                  aria-label={b.title + " 이전 페이지"}
                >
                  이전
                </button>
                <label>
                  <select
                    value={current}
                    aria-label={b.title + " 페이지"}
                    onChange={(e) => turn(Number(e.target.value))}
                  >
                    {Array.from({ length: last + 1 }, (_, k) => (
                      <option value={k} key={k}>
                        {k + 1} / {last + 1}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="ch-btn"
                  type="button"
                  disabled={current === last}
                  onClick={() => turn(current + 1)}
                  aria-label={b.title + " 다음 페이지"}
                >
                  다음
                </button>
              </div>
            )}
            {last > 0 && <em>현재 페이지의 행만 인쇄했습니다.</em>}
          </div>
        </>
      ) : (
        <p className="ch-empty">표시할 행이 없습니다.</p>
      )}
    </section>
  );
}

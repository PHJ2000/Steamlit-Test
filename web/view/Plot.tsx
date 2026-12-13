import { flushSync } from "react-dom";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { chart } from "../core/math";
import { fmtOp, nfmt } from "../core/types";
import type { Chart, Data } from "../core/types";
import type { Point } from "../core/math";

function ticks(input: number[]) {
  const low = Math.min(...input, 0);
  const high = Math.max(...input, 0);
  const target = (high - low || 1) / 4;
  const pow = 10 ** Math.floor(Math.log10(target));
  const unit = [1, 2, 2.5, 5, 10].find((n) => pow * n >= target) ?? 10;
  const step = pow * unit;
  const min = Math.floor(low / step) * step;
  const max = Math.ceil((high || (low ? 0 : 1)) / step) * step;
  const list = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) =>
    Number((min + i * step).toPrecision(11)),
  );
  return { min, max, list };
}
function compact(v: number) {
  if (Math.abs(v) < 1e-12) return "0";
  if (Math.abs(v) < 1e-3) return v.toExponential(1);
  if (Math.abs(v) < 1e4) return String(Number(v.toPrecision(5)));
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumSignificantDigits: 4 }).format(v);
}
function trimLabel(value: string, room: number) {
  const size = Math.max(1, Math.floor(room / 12));
  const runes = Array.from(value);
  return runes.length > size ? runes.slice(0, Math.max(1, size - 1)).join("") + "…" : value;
}
function Graphic({ b, points }: { b: Chart; points: Point[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const fill = "fill-" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [w, width] = useState(620);
  const [selected, set] = useState<number | null>(null);
  useEffect(() => {
    const element = ref.current!;
    function resize() {
      width(Math.max(120, Math.round(element.getBoundingClientRect().width)));
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(element);
    function printing() {
      // Print events consume the DOM before a queued render can update the viewBox.
      flushSync(() => width(640));
    }
    window.addEventListener("beforeprint", printing);
    window.addEventListener("afterprint", resize);
    return () => {
      ro.disconnect();
      window.removeEventListener("beforeprint", printing);
      window.removeEventListener("afterprint", resize);
    };
  }, []);
  const nums = points.map((p) => Number(p.scaled) / 10 ** b.measure.places);
  const { min, max, list } = ticks(nums);
  const left = Math.max(28, ...list.map((v) => compact(v).length * 7 + 11));
  const bottom = 187,
    top = 15;
  const plot = Math.max(40, w - left - 6);
  const step = plot / nums.length,
    bw = Math.min(70, step * 0.62);
  const x = (i: number) => left + step * (i + 0.5);
  const y = (v: number) => top + ((bottom - top) * (max - v)) / (max - min);
  const current = selected !== null && points[selected] ? selected : null;
  const line = nums.map((v, i) => (i ? "L" : "M") + x(i) + " " + y(v)).join(" ");
  const skip = Math.max(
    1,
    Math.ceil(Math.min(74, Math.max(...points.map((p) => Array.from(p.key).length * 12 + 10))) / step),
  );
  const show = step >= 60 && points.every((p) => Array.from(p.display).length * 8 < step - 4) && min === 0;
  return (
    <div ref={ref} className="ch-graphic">
      <svg
        width="100%"
        height={222}
        viewBox={`0 0 ${w} 222`}
        role="img"
        aria-label={b.title + " · 아래 수치 보기에서 모든 값을 확인할 수 있습니다."}
      >
        <defs>
          <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--a)" stopOpacity=".24" />
            <stop offset="1" stopColor="var(--a)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {list.map((v) => (
          <g key={v}>
            <path d={`M${left} ${y(v)}h${plot}`} className={v === 0 ? "ch-zero" : "ch-grid"} />
            <text x={left - 10} y={y(v) + 4} textAnchor="end">
              {compact(v)}
            </text>
          </g>
        ))}
        {b.style === "line" && (
          <>
            {min === 0 && (
              <path
                d={line + ` L${x(nums.length - 1)} ${bottom} L${x(0)} ${bottom}Z`}
                fill={`url(#${fill})`}
              />
            )}
            <path
              d={line}
              fill="none"
              stroke="var(--a)"
              strokeWidth="3"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        )}
        {points.map((p, i) => {
          const v = nums[i],
            cx = x(i),
            cy = y(v),
            zero = y(0),
            length = Math.abs(cy - zero);
          const ry = Math.min(5, bw / 3, length / 2);
          const dir = v < 0 ? 1 : -1;
          return (
            <g key={i} data-point={i}>
              {b.style === "bar" ? (
                <path
                  d={`M${cx - bw / 2} ${zero}V${cy - dir * ry}q0 ${dir * ry} ${ry} ${dir * ry}H${cx + bw / 2 - ry}q${ry} 0 ${ry} ${-dir * ry}V${zero}Z`}
                  fill="var(--a)"
                  opacity={current !== null && current !== i ? 0.52 : 0.9}
                />
              ) : (
                <circle
                  cx={cx}
                  cy={cy}
                  r={current === i ? 6 : Math.min(4, step * 0.3)}
                  fill="var(--a)"
                  stroke="var(--paper)"
                  strokeWidth="2"
                />
              )}
              {show && (
                <text x={cx} y={cy - 7} textAnchor="middle" className="ch-value">
                  {p.display}
                </text>
              )}
              {i % skip === 0 && (
                <text x={cx} y={210} textAnchor="middle">
                  {trimLabel(p.key, Math.min(step * skip - 4, step + 22))}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="ch-hover" style={{ left, width: plot }} role="group" aria-label="차트 값">
        {points.map((p, i) => (
          <button
            key={i}
            type="button"
            aria-label={p.key + " · " + p.display}
            onMouseEnter={() => set(i)}
            onMouseLeave={() => set(null)}
            onFocus={() => set(i)}
            onBlur={() => set(null)}
            onClick={() => set(i)}
            onKeyDown={(e) => {
              if (e.key === "Escape") set(null);
            }}
          />
        ))}
      </div>
      {current !== null && (
        <div
          className="ch-tip"
          aria-hidden="true"
          style={{ left: Math.min(Math.max(0.5 * Math.min(180, w), x(current)), w - 0.5 * Math.min(180, w)) }}
        >
          <span>{points[current].key}</span>
          <strong>{points[current].display}</strong>
        </div>
      )}
    </div>
  );
}
export function Plot({ block: b, data }: { block: Chart; data: Data }) {
  const series = useMemo(() => chart(data, b), [data, b]);
  const p = series.points;
  return (
    <div className="ch-chart">
      <div className="ch-chart-title">
        <h2>{b.title}</h2>
        <span>
          <i />
          {fmtOp(b.measure)}
          {b.measure.unit ? " (" + b.measure.unit + ")" : ""}
        </span>
      </div>
      {p.length ? <Graphic b={b} points={p} /> : <p className="ch-empty">표시할 숫자가 없습니다.</p>}
      <details className="ch-figures">
        <summary>
          수치 보기{" "}
          <span>
            {p.length} / {nfmt(series.total)}개 범주
          </span>
        </summary>
        {series.missing > 0 && <p>값이 비어 있는 {nfmt(series.missing)}개 범주는 계산에서 제외했습니다.</p>}
        {p.length > 0 && (
          <table aria-label={b.title + " 수치"}>
            <thead>
              <tr>
                <th scope="col">{b.category}</th>
                <th scope="col">{b.measure.label}</th>
              </tr>
            </thead>
            <tbody>
              {p.map((d, i) => (
                <tr key={i}>
                  <th scope="row">{d.key}</th>
                  <td>{d.display}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </details>
    </div>
  );
}

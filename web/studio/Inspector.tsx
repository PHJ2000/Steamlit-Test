import type { ReactNode } from "react";
import { columnsOf } from "../core/validation";
import type { Block, Chart, Data, Measure, Metrics, Op, Page, Table, Theme } from "../core/types";
import { themes, operations, names, counted } from "../core/types";
import { suggested } from "../core/edit";
import { Btn, Icon, Notice } from "./ui";
import { useStudio } from "./ctx";

type InputProps = {
  label: string;
  id: string;
  value: string;
  max: number;
  multi?: number;
  on: (value: string) => void;
  required?: boolean;
};
function Field({ label, id, value, max, on, multi, required }: InputProps) {
  const invalid = required && !value.trim();
  const props = {
    id,
    value,
    maxLength: max,
    required,
    "aria-invalid": !!invalid,
    autoComplete: "off",
    spellCheck: false,
  } as const;
  return (
    <label className="setting" htmlFor={id}>
      <span>{label}</span>
      {multi ? (
        <textarea rows={multi} {...props} onChange={(e) => on(e.target.value)} />
      ) : (
        <input type="text" {...props} onChange={(e) => on(e.target.value)} />
      )}
      {invalid && <small className="field-error">저장하기 전에 입력하세요.</small>}
    </label>
  );
}
function Options({
  id,
  label,
  value,
  on,
  values,
  blank,
  children,
}: {
  id: string;
  label: string;
  value: string | number;
  on: (v: string) => void;
  values?: string[];
  blank?: string;
  children?: ReactNode;
}) {
  return (
    <label className="setting" htmlFor={id}>
      <span>{label}</span>
      <select id={id} value={value} onChange={(e) => on(e.target.value)}>
        {blank && <option value="">{blank}</option>}
        {values?.map((v) => (
          <option value={v} key={v}>
            {v}
          </option>
        ))}
        {children}
      </select>
    </label>
  );
}
function Style({ p, change }: { p: Page; change: (params: Partial<Page>, batch?: string) => void }) {
  return (
    <section className="section-opts">
      <h3>
        <Icon name="palette" size={16} />
        화면 테마
      </h3>
      <div className="tones" role="group" aria-label="강조 색상">
        {(Object.keys(themes) as Theme[]).map((key) => (
          <button
            type="button"
            data-color={key}
            key={key}
            title={themes[key].name}
            aria-label={themes[key].name}
            aria-pressed={key === p.theme}
            onClick={() => change({ theme: key })}
          >
            <i style={{ backgroundColor: themes[key].light }}>
              {key === p.theme && <Icon name="check" size={15} />}
            </i>
          </button>
        ))}
      </div>
      <div className="switch" role="group" aria-label="배경">
        <button
          type="button"
          id="light"
          aria-pressed={p.mode === "light"}
          onClick={() => change({ mode: "light" })}
        >
          밝게
        </button>
        <button
          type="button"
          id="dark"
          aria-pressed={p.mode === "dark"}
          onClick={() => change({ mode: "dark" })}
        >
          어둡게
        </button>
      </div>
      <label className="tick">
        <input
          id="wide"
          type="checkbox"
          checked={p.wide}
          onChange={(e) => change({ wide: e.target.checked })}
        />
        넓은 화면 사용
      </label>
    </section>
  );
}
function Cover() {
  const { doc, apply } = useStudio();
  const p = doc.page;
  function set(delta: Partial<Page>, batch = "") {
    apply({ ...doc, page: { ...p, ...delta } }, "page", batch);
  }
  return (
    <>
      <Field
        label="제목"
        id="page-title"
        required
        value={p.title}
        max={96}
        on={(title) => set({ title }, "page-title")}
      />
      <Field
        label="머리글"
        id="page-kicker"
        value={p.kicker}
        max={80}
        on={(kicker) => set({ kicker }, "page-kicker")}
      />
      <Field
        label="설명"
        id="page-description"
        value={p.description}
        max={500}
        multi={3}
        on={(description) => set({ description }, "page-description")}
      />
      <Field
        label="꼬리글"
        id="page-footer"
        value={p.footer}
        max={320}
        multi={2}
        on={(footer) => set({ footer }, "page-footer")}
      />
      <Style p={p} change={set} />
    </>
  );
}
function Filters() {
  const { doc, apply, show } = useStudio();
  const keys = doc.filters;
  const { filters } = columnsOf(doc.data);
  return (
    <>
      <p>두 개까지 지정할 수 있습니다. 둘 다 선택하면 두 조건에 모두 맞는 행을 사용합니다.</p>
      {[0, 1].map((i) => (
        <Options
          key={i}
          label={i === 0 ? "첫 번째 필터" : "두 번째 필터"}
          id={"filter-" + i}
          value={keys[i] || ""}
          values={filters.filter((k) => k !== keys[1 - i])}
          blank="사용 안 함"
          on={(v) => {
            const next = [...keys];
            next[i] = v;
            apply({ ...doc, filters: next.filter(Boolean) });
          }}
        />
      ))}
      <Notice>
        {filters.length
          ? "한 줄 60자 이내, 120종 이하인 열을 골라 주세요."
          : "먼저 60자 이내, 120종 이하인 열이 있는 CSV를 추가하세요."}
      </Notice>
      <Btn icon="data" id="inspect-data" onClick={() => show("data")}>
        데이터 확인
      </Btn>
    </>
  );
}
function MeasureFields({
  data,
  m,
  prefix,
  change,
}: {
  data: Data;
  m: Measure;
  prefix: string;
  change: (n: Measure, batch?: string) => void;
}) {
  const { numbers } = columnsOf(data);
  const options = m.op === "unique" ? data.columns : numbers;
  function update(op: Op, field?: string) {
    const next = suggested(data, op, field);
    const old = suggested(data, m.op, m.field);
    change({
      ...next,
      label: m.label === old.label || m.label === m.field ? next.label : m.label,
      unit: m.unit,
      places: op === m.op ? m.places : next.places,
    });
  }
  return (
    <>
      <Options
        id={prefix + "-op"}
        label="집계 방식"
        value={m.op}
        on={(v) => {
          const op = v as Op;
          const allowed = op === "unique" ? data.columns : numbers;
          update(op, allowed.includes(m.field) ? m.field : undefined);
        }}
      >
        {(Object.keys(operations) as Op[]).map((op) => (
          <option
            key={op}
            value={op}
            disabled={op === "unique" ? !data.columns.length : op !== "count" && !numbers.length}
          >
            {operations[op]}
          </option>
        ))}
      </Options>
      {m.op !== "count" && (
        <Options
          id={prefix + "-field"}
          label="값을 읽을 열"
          value={m.field}
          on={(v) => update(m.op, v)}
          values={options}
        />
      )}
      <Field
        required
        label="표시 이름"
        max={40}
        id={prefix + "-label"}
        value={m.label}
        on={(label) => change({ ...m, label }, prefix + "-label")}
      />
      <div className="pair">
        <Field
          label="단위"
          max={10}
          id={prefix + "-unit"}
          value={m.unit}
          on={(unit) => change({ ...m, unit }, prefix + "-unit")}
        />
        {!counted(m.op) && (
          <Options
            id={prefix + "-places"}
            label="소수 자리"
            value={m.places}
            values={["0", "1", "2", "3", "4"]}
            on={(n) => change({ ...m, places: Number(n) })}
          />
        )}
      </div>
    </>
  );
}
function ChartFields({ b }: { b: Chart }) {
  const { adjust, doc } = useStudio();
  const { groups } = columnsOf(doc.data);
  return (
    <>
      <Field
        label="제목"
        required
        id="chart-title"
        value={b.title}
        max={96}
        on={(title) => adjust({ ...b, title }, "chart-title")}
      />
      <div className="setting">
        <span>차트 모양</span>
        <div className="switch" role="group" aria-label="차트 모양">
          <button
            type="button"
            aria-pressed={b.style === "bar"}
            id="bar"
            onClick={() => adjust({ ...b, style: "bar" })}
          >
            <Icon name="chart" size={16} />
            막대
          </button>
          <button
            type="button"
            aria-pressed={b.style === "line"}
            id="line"
            onClick={() => adjust({ ...b, style: "line" })}
          >
            <Icon name="line" size={16} />선
          </button>
        </div>
      </div>
      <Options
        label="가로축 · 묶을 열"
        id="chart-category"
        value={b.category}
        values={groups}
        on={(category) => adjust({ ...b, category })}
      />
      <MeasureFields
        data={doc.data}
        m={b.measure}
        prefix="value"
        change={(measure, key) => adjust({ ...b, measure }, key)}
      />
      <div className="pair">
        <Options
          label="표시 순서"
          id="chart-order"
          value={b.order}
          on={(order) => adjust({ ...b, order: order as Chart["order"] })}
        >
          <option value="source">원본 순</option>
          <option value="desc">큰 값부터</option>
          <option value="asc">작은 값부터</option>
        </Options>
        <Options
          label="최대 항목"
          id="chart-limit"
          value={b.limit}
          values={Array.from({ length: 23 }, (_, i) => String(i + 2))}
          on={(limit) => adjust({ ...b, limit: Number(limit) })}
        />
      </div>
      <small>원본에서 처음 나온 순서로 그룹을 만듭니다. 숫자가 없는 그룹은 제외합니다.</small>
    </>
  );
}
function MetricFields({ b }: { b: Metrics }) {
  const { doc, adjust } = useStudio();
  return (
    <>
      {b.items.map((m, i) => (
        <details key={i} className="series-settings" open={i === 0}>
          <summary>
            {i + 1}. {m.label || "새 지표"}
          </summary>
          <div>
            <MeasureFields
              data={doc.data}
              m={m}
              prefix={"item-" + i}
              change={(next, batch) =>
                adjust({ ...b, items: b.items.map((v, j) => (i === j ? next : v)) }, batch)
              }
            />
            <div className="row">
              <Btn
                tone="plain"
                icon="up"
                label="왼쪽으로"
                disabled={!i}
                onClick={() => {
                  const items = b.items.slice();
                  items.splice(i - 1, 0, ...items.splice(i, 1));
                  adjust({ ...b, items });
                }}
              />
              <Btn
                tone="plain"
                icon="down"
                label="오른쪽으로"
                disabled={i === b.items.length - 1}
                onClick={() => {
                  const items = b.items.slice();
                  items.splice(i + 1, 0, ...items.splice(i, 1));
                  adjust({ ...b, items });
                }}
              />
              <Btn
                tone="plain"
                disabled={b.items.length === 1}
                onClick={() => adjust({ ...b, items: b.items.filter((_, j) => j !== i) })}
              >
                지표 삭제
              </Btn>
            </div>
          </div>
        </details>
      ))}
      {b.items.length < 4 && (
        <Btn
          tone="pale"
          icon="add"
          id="add-measure"
          onClick={() => adjust({ ...b, items: [...b.items, suggested(doc.data, "count")] })}
        >
          지표 추가
        </Btn>
      )}
      <small>
        숫자가 비어 있으면 합계와 평균에서 제외합니다. 고유값 수는 비어 있지 않은 서로 다른 원문 값의
        개수입니다.
      </small>
    </>
  );
}
function TableFields({ b }: { b: Table }) {
  const { doc, adjust } = useStudio();
  const all = [...b.columns, ...doc.data.columns.filter((k) => !b.columns.includes(k))];
  return (
    <>
      <Field
        required
        label="제목"
        max={96}
        id="table-title"
        value={b.title}
        on={(title) => adjust({ ...b, title }, "table-title")}
      />
      <Options
        id="table-size"
        label="페이지당 행 수"
        value={b.size}
        values={["5", "10", "20", "50"]}
        on={(size) => adjust({ ...b, size: Number(size) })}
      />
      <label className="tick">
        <input
          type="checkbox"
          id="allow-csv"
          checked={b.download}
          onChange={(e) => adjust({ ...b, download: e.target.checked })}
        />
        선택한 행 CSV 버튼
      </label>
      <small>버튼을 숨겨도 보고서를 받은 사람이 포함된 값에 접근할 수 있습니다.</small>
      <div className="setting">
        <span>표시할 열 · {b.columns.length} / 12</span>
        {all.map((key, i) => {
          const on = b.columns.includes(key);
          return (
            <div className="choose-field" key={key}>
              <label className="tick">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={on ? b.columns.length === 1 : b.columns.length >= 12}
                  onChange={() =>
                    adjust({ ...b, columns: on ? b.columns.filter((k) => k !== key) : [...b.columns, key] })
                  }
                />
                {key}
              </label>
              {on && (
                <Btn
                  icon="up"
                  tone="plain"
                  label={key + " 앞으로"}
                  disabled={!i}
                  onClick={() => {
                    const cols = b.columns.slice();
                    cols.splice(i - 1, 0, ...cols.splice(i, 1));
                    adjust({ ...b, columns: cols });
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
function Fields({ b }: { b: Block }) {
  const { adjust } = useStudio();
  switch (b.kind) {
    case "metrics":
      return <MetricFields b={b} />;
    case "chart":
      return <ChartFields b={b} />;
    case "table":
      return <TableFields b={b} />;
    case "divider":
      return <p>두 내용 사이에 가는 선을 긋습니다. 위아래 화살표로 위치를 조절하세요.</p>;
    default:
      return (
        <Field
          required
          label={names[b.kind]}
          value={b.text}
          id="block-text"
          max={b.kind === "header" ? 120 : 2000}
          multi={b.kind === "header" ? 0 : 7}
          on={(text) => adjust({ ...b, text }, "copy")}
        />
      );
  }
}
export function Inspector() {
  const { doc, focus, block, insert, show, step } = useStudio();
  const index = doc.blocks.findIndex((b) => b.id === focus);
  const title = block ? names[block.kind] : focus === "filters" ? "필터" : "문서와 테마";
  return (
    <div className="inspector">
      <div className="side-head">
        <h2>
          <Icon name={block?.kind ?? (focus === "filters" ? "filters" : "settings")} size={17} />
          {title}
        </h2>
        {block && (
          <div className="row">
            <Btn
              id="raise"
              icon="up"
              tone="plain"
              label="위로 이동"
              disabled={index === 0}
              onClick={() => step(index - 1)}
            />
            <Btn
              id="lower"
              icon="down"
              tone="plain"
              label="아래로 이동"
              disabled={index === doc.blocks.length - 1}
              onClick={() => step(index + 1)}
            />
          </div>
        )}
      </div>
      <div className="settings-list" key={focus}>
        {block ? <Fields b={block} /> : focus === "filters" ? <Filters /> : <Cover />}
        {block && (
          <div className="actions">
            <Btn icon="duplicate" id="duplicate" onClick={() => insert(block)}>
              복제
            </Btn>
            <Btn icon="trash" id="remove" tone="plain" className="red" onClick={() => show("remove")}>
              삭제
            </Btn>
          </div>
        )}
      </div>
    </div>
  );
}

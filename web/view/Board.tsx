import { useId, useMemo } from "react";
import type { CSSProperties, ReactNode } from "react";
import { aggregate, display, select, filterValues } from "../core/math";
import { colors, nfmt, label, names, fmtOp } from "../core/types";
import type { Sheet, Block, Choices, Data } from "../core/types";
import { Plot } from "./Plot";
import { Grid } from "./Grid";

function Body({ b, data }: { b: Block; data: Data }) {
  switch (b.kind) {
    case "header":
      return <h2 className="ch-header">{b.text}</h2>;
    case "body":
      return <p className="ch-copy">{b.text}</p>;
    case "notice":
      return <p className="ch-note">{b.text}</p>;
    case "divider":
      return <hr />;
    case "chart":
      return <Plot block={b} data={data} />;
    case "table":
      return <Grid block={b} data={data} />;
    case "metrics":
      return (
        <div className="ch-metrics" data-count={b.items.length}>
          {b.items.map((m, i) => {
            const value = display(aggregate(data, m), m);
            return (
              <div
                className={"ch-metric" + (m.label.length > 8 || value.length > 14 ? " ch-tall" : "")}
                key={i}
                title={fmtOp(m)}
              >
                <span>{m.label}</span>
                <b className={value.length > 12 ? "ch-long" : ""} data-metric={b.id + "-" + i}>
                  {value}
                </b>
              </div>
            );
          })}
        </div>
      );
  }
}
export type Edit = { focus: string; select: (id: string) => void };
function Section({
  block,
  name,
  edit,
  children,
}: {
  block: string;
  name: string;
  edit?: Edit;
  children: ReactNode;
}) {
  return (
    <div
      className={["ch-section", edit ? "ch-click" : "", edit?.focus === block ? "ch-picked" : ""].join(" ")}
      data-section={block}
      onClick={(e) => {
        if (
          edit &&
          !(e.target as Element).closest("a,button,select,summary,label,option,input,textarea,details") &&
          !window.getSelection()?.toString()
        )
          edit.select(block);
      }}
    >
      {edit && (
        <button
          type="button"
          className="ch-edit"
          aria-pressed={edit.focus === block}
          aria-label={name + " 편집"}
          onClick={() => edit.select(block)}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="m2 11 9-9 3 3-9 9H2v-3ZM9 4l3 3" />
          </svg>
        </button>
      )}
      {children}
    </div>
  );
}
export function Board({
  doc,
  choices,
  setChoices,
  edit,
}: {
  doc: Sheet;
  choices: Choices;
  setChoices: (c: Choices) => void;
  edit?: Edit;
}) {
  const p = doc.page;
  const active = useMemo(() => select(doc.data, choices), [doc.data, choices]);
  const title = useId();
  return (
    <article
      className={"ch-board " + (p.mode === "dark" ? "ch-dark" : "") + (p.wide ? " ch-wide" : "")}
      data-mode={p.mode}
      aria-labelledby={title}
      style={{ "--a": colors(p) } as CSSProperties}
    >
      <div className="ch-column">
        <Section edit={edit} name="표지" block="page">
          <header className="ch-heading">
            {p.kicker && <p className="ch-kicker">{p.kicker}</p>}
            <h1 id={title}>{p.title}</h1>
            {p.description && <p className="ch-description">{p.description}</p>}
          </header>
        </Section>
        {doc.filters.length > 0 && (
          <Section edit={edit} name="필터" block="filters">
            <div className="ch-filters">
              {doc.filters.map((field, i) => {
                const values = filterValues(doc.data, field);
                const value = choices.get(field);
                const index = value === undefined ? -1 : values.indexOf(value);
                return (
                  <label key={field}>
                    <span>{field}</span>
                    <select
                      data-filter={i}
                      value={index}
                      onChange={(e) => {
                        const id = Number(e.target.value);
                        const next = new Map(choices);
                        if (id < 0) next.delete(field);
                        else next.set(field, values[id]);
                        setChoices(next);
                      }}
                    >
                      <option value="-1">전체</option>
                      {values.map((v, k) => (
                        <option key={k} value={k}>
                          {label(v)}
                        </option>
                      ))}
                    </select>
                    <b>{value === undefined ? "전체" : label(value)}</b>
                  </label>
                );
              })}
              <div className="ch-filter-state">
                <span role="status">
                  {nfmt(active.rows.length)} / {nfmt(doc.data.rows.length)}행
                </span>
                {choices.size > 0 && (
                  <button className="ch-btn" type="button" data-reset onClick={() => setChoices(new Map())}>
                    초기화
                  </button>
                )}
              </div>
            </div>
            {!active.rows.length && (
              <p className="ch-empty" role="status">
                조건에 맞는 데이터가 없습니다. 필터를 바꿔 보세요.
              </p>
            )}
          </Section>
        )}
        {doc.blocks.map((b, i) => (
          <Section edit={edit} key={b.id} name={i + 1 + "번째 " + names[b.kind]} block={b.id}>
            <Body b={b} data={active} />
          </Section>
        ))}
        {!!p.footer && (
          <Section
            edit={
              edit
                ? {
                    ...edit,
                    focus: edit.focus === "page" ? "foot" : edit.focus,
                    select: () => edit.select("page"),
                  }
                : undefined
            }
            name="꼬리글"
            block="foot"
          >
            <footer className="ch-footer">{p.footer}</footer>
          </Section>
        )}
      </div>
    </article>
  );
}

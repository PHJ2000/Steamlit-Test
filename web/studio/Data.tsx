import { useMemo, useState, useRef } from "react";
import type { DragEvent } from "react";
import { csv, delimiters } from "../core/csv";
import type { Delimiter } from "../core/csv";
import { auto, detach, remap } from "../core/edit";
import { keepColumns } from "../core/math";
import { profiles } from "../core/validation";
import type { Data } from "../core/types";
import { expect, limits, nfmt, usedColumns, message, utf8 } from "../core/types";
import { useStudio } from "./ctx";
import { Dialog, Btn, Notice, Icon } from "./ui";

function Sample({ table }: { table: Data }) {
  const info = profiles(table);
  return (
    <div className="data-sample">
      <div className="spread">
        <b>
          {nfmt(table.rows.length)}행 · {table.columns.length}열
        </b>
        <small>첫 {Math.min(table.rows.length, 4)}행 미리보기</small>
      </div>
      <div className="data-grid" tabIndex={0} role="region" aria-label="데이터 요약">
        <table>
          <thead>
            <tr>
              {table.columns.map((k) => {
                const meta = info.get(k)!;
                return (
                  <th scope="col" key={k}>
                    {k}
                    <small>
                      {meta.missing === table.rows.length ? "빈 열" : meta.numeric ? "숫자" : "텍스트"} · 빈칸{" "}
                      {meta.missing}
                    </small>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {table.rows.slice(0, 4).map((row, i) => (
              <tr key={i}>
                {row.map((v, j) => (
                  <td key={j} title={v}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

type Idea = "fresh" | "keep";
export function DataDialog() {
  const { doc, close, load } = useStudio();
  const [active, change] = useState<"current" | "open" | "paste">(doc.data.rows.length ? "current" : "open");
  const [source, set] = useState("");
  const [name, file] = useState("");
  const [error, fail] = useState("");
  const [working, busy] = useState(false);
  const [over, drag] = useState(false);
  const [title, rename] = useState("새 데이터 보고서");
  const [strategy, choose] = useState<Idea>("fresh");
  const [delimiter, select] = useState<Delimiter>("auto");
  const [exclude, omit] = useState(new Set<string>());
  const [mapping, map] = useState(new Map<string, string>());
  const keys = usedColumns(doc);
  const picker = useRef<HTMLInputElement>(null);
  const parsed = useMemo<{ data?: Data; error?: string } | undefined>(() => {
    if (!source || active === "current") return;
    try {
      return csv(source, delimiter);
    } catch (e) {
      return { error: message(e) };
    }
  }, [source, delimiter, active]);
  const full = parsed?.data;
  const include = full?.columns.filter((k) => !exclude.has(k)) ?? [];
  const next = useMemo(() => {
    if (!full) return;
    try {
      const columns = full.columns.filter((k) => !exclude.has(k));
      expect(columns.length, "하나 이상의 열을 선택하세요.");
      const data = keepColumns(full, columns);
      if (strategy === "fresh") return { doc: auto(data, title) };
      const fields = new Map<string, string>();
      for (const k of usedColumns(doc)) fields.set(k, mapping.get(k) ?? (columns.includes(k) ? k : ""));
      return { doc: remap(doc, data, fields) };
    } catch (e) {
      return { error: message(e) };
    }
  }, [full, exclude, strategy, mapping, doc, title]);
  function reset() {
    fail("");
    omit(new Set());
    map(new Map());
  }
  async function incoming(files: File[]) {
    if (!files.length || working) return;
    reset();
    file("");
    set("");
    busy(true);
    try {
      expect(files.length === 1, "CSV 하나를 선택하세요.");
      expect(files[0].size <= limits.csv, "CSV는 2 MiB까지만 열 수 있습니다.");
      const body = utf8(new Uint8Array(await files[0].arrayBuffer()));
      expect(body.length, "빈 파일입니다.");
      file(files[0].name);
      set(body);
    } catch (e) {
      fail(message(e));
    } finally {
      busy(false);
    }
  }
  function drop(e: DragEvent) {
    e.preventDefault();
    drag(false);
    void incoming([...e.dataTransfer.files]);
  }
  function detachData() {
    if (
      confirm(
        "현재 데이터와 연결된 필터·지표·차트·표를 모두 비울까요? 이전 데이터와 되돌리기 내역을 이 편집기에서 지웁니다. 보관함의 기존 파일은 유지됩니다.",
      )
    )
      load(detach(doc), null, true);
  }
  const chooseTab = (to: typeof active) => {
    if (to === active) return;
    reset();
    file("");
    set("");
    change(to);
  };
  return (
    <Dialog
      wide
      title="데이터 관리"
      busy={working}
      close={close}
      actions={
        <>
          <Btn onClick={close} disabled={working}>
            닫기
          </Btn>
          {active === "current" ? (
            <Btn icon="upload" id="replace-data" tone="primary" onClick={() => change("open")}>
              CSV 가져오기
            </Btn>
          ) : (
            <Btn
              id="accept-data"
              disabled={!next?.doc || working}
              tone="primary"
              onClick={() => next?.doc && load(next.doc, null, true)}
            >
              {strategy === "fresh" ? "새 보고서 만들기" : "연결한 데이터 적용"}
            </Btn>
          )}
        </>
      }
    >
      <div className="switch" role="group" aria-label="데이터 입력">
        {doc.data.rows.length > 0 && (
          <button
            disabled={working}
            type="button"
            id="current"
            aria-pressed={active === "current"}
            onClick={() => chooseTab("current")}
          >
            현재 자료
          </button>
        )}
        <button
          type="button"
          id="file-data"
          disabled={working}
          aria-pressed={active === "open"}
          onClick={() => chooseTab("open")}
        >
          파일 열기
        </button>
        <button
          type="button"
          id="paste-data"
          disabled={working}
          aria-pressed={active === "paste"}
          onClick={() => chooseTab("paste")}
        >
          붙여넣기
        </button>
      </div>
      {active === "current" ? (
        <>
          {doc.data.columns.length ? (
            <Sample table={doc.data} />
          ) : (
            <p>행 수만 남긴 자료입니다. {nfmt(doc.data.rows.length)}행</p>
          )}
          <h3>공유본에 들어갈 열 · {keys.length}개</h3>
          <div className="tags">
            {keys.map((k) => (
              <b key={k}>{k}</b>
            ))}
          </div>
          <p>
            지표, 표, 차트, 필터에서 사용한 열의 값이 들어갑니다. 추가로 가져온 열은 작업 JSON과 기기
            보관함에만 남습니다.
          </p>
          <Btn tone="plain" className="red" id="detach" icon="trash" onClick={detachData}>
            데이터와 연결된 블록 비우기
          </Btn>
        </>
      ) : (
        <>
          {active === "open" ? (
            <>
              <input
                ref={picker}
                id="input-csv"
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
                hidden
                disabled={working}
                onChange={(e) => {
                  const files = [...(e.target.files ?? [])];
                  e.target.value = "";
                  void incoming(files);
                }}
              />
              <button
                type="button"
                id="pick-csv"
                className={"drop" + (over ? " over" : "")}
                disabled={working}
                onClick={() => picker.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  drag(true);
                }}
                onDragLeave={() => drag(false)}
                onDrop={drop}
              >
                <Icon name="upload" size={22} />
                <b>{working ? "읽는 중" : name || "CSV 파일을 끌어 놓거나 선택하세요"}</b>
                <span>{name ? "다른 파일을 고르려면 클릭하세요." : "첫 줄에 열 이름이 있는 UTF-8 파일"}</span>
              </button>
            </>
          ) : (
            <label className="setting">
              <span>표를 복사해 열 이름부터 붙여넣으세요.</span>
              <textarea
                id="paste"
                placeholder={"과목,참여자\n음악,32\n미술,24"}
                autoComplete="off"
                spellCheck={false}
                rows={5}
                value={source}
                onChange={(e) => {
                  reset();
                  set(e.target.value);
                }}
              />
            </label>
          )}
          <div className="delimiter">
            <label className="setting">
              <span>구분자</span>
              <select
                id="delimiter"
                value={delimiter}
                onChange={(e) => {
                  reset();
                  select(e.target.value as Delimiter);
                }}
              >
                {(Object.keys(delimiters) as Delimiter[]).map((k) => (
                  <option key={k} value={k}>
                    {delimiters[k]}
                  </option>
                ))}
              </select>
            </label>
            <small>
              최대 2 MiB · 5,000행 · 24열 · 60,000셀
              <br />
              숫자 값은 쉼표 없이 입력하세요.
            </small>
          </div>
          <Notice error>{error || parsed?.error}</Notice>
          {full && (
            <>
              <Sample table={full} />
              <details className="disclosure">
                <summary>
                  가져올 열 선택 · {include.length} / {full.columns.length}개
                </summary>
                <div className="checks">
                  {full.columns.map((k, i) => (
                    <label key={k} className="tick">
                      <input
                        data-keep={i}
                        type="checkbox"
                        checked={!exclude.has(k)}
                        onChange={() => {
                          const next = new Set(exclude);
                          if (next.has(k)) next.delete(k);
                          else next.add(k);
                          omit(next);
                        }}
                      />
                      {k}
                    </label>
                  ))}
                </div>
              </details>
              <div className="switch" role="group" aria-label="새 데이터로 작업할 방식">
                <button
                  type="button"
                  id="auto"
                  aria-pressed={strategy === "fresh"}
                  onClick={() => choose("fresh")}
                >
                  자동 구성
                </button>
                <button
                  type="button"
                  id="bind"
                  aria-pressed={strategy === "keep"}
                  onClick={() => choose("keep")}
                >
                  현재 구성 유지
                </button>
              </div>
              {strategy === "fresh" ? (
                <>
                  <label className="setting">
                    <span>새 제목</span>
                    <input
                      id="auto-title"
                      maxLength={96}
                      value={title}
                      onChange={(e) => rename(e.target.value)}
                      autoComplete="off"
                    />
                  </label>
                  <p>
                    숫자 열에서 지표를 추천하고 처음 6개 열로 표를 만듭니다. 우편번호나 코드처럼 합계가 필요
                    없는 열은 지표 설정에서 바꾸세요.
                  </p>
                </>
              ) : (
                <>
                  <p>기존 필터와 블록에 연결할 열을 고르세요. 제목과 단위는 직접 확인하세요.</p>
                  <div className="checks">
                    {keys.map((k, i) => (
                      <label className="setting" key={k}>
                        <span>{k}</span>
                        <select
                          data-bind={i}
                          value={mapping.get(k) ?? (include.includes(k) ? k : "")}
                          onChange={(e) => map(new Map(mapping).set(k, e.target.value))}
                        >
                          <option value="">연결할 열 선택</option>
                          {include.map((k) => (
                            <option value={k} key={k}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                </>
              )}
              <Notice error>{next?.error}</Notice>
              {next?.doc && (
                <Notice>
                  가져올 {include.length}개 열 중 {usedColumns(next.doc).length}개가 화면에서 사용됩니다. 새
                  작업으로 열고 되돌리기 내역은 비웁니다.
                </Notice>
              )}
            </>
          )}
        </>
      )}
    </Dialog>
  );
}

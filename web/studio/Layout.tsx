import { useState, useMemo, useRef, useLayoutEffect } from "react";
import { nfmt, names, isData, bytes, usedColumns, message } from "../core/types";
import type { Block, Kind } from "../core/types";
import { project } from "../core/math";
import { sources } from "../core/publish";
import { Board } from "../view/Board";
import { Brand, Btn, Icon, Notice, Dialog } from "./ui";
import type { IconName } from "./ui";
import { useStudio } from "./ctx";
import type { Mode } from "./ctx";
import { Inspector } from "./Inspector";

function Modes() {
  const { mode, switchTo } = useStudio();
  const tabs: [Mode, IconName, string][] = [
    ["edit", "edit", "편집"],
    ["preview", "eye", "미리보기"],
    ["source", "code", "코드"],
  ];
  return (
    <nav className="switch view-tabs" aria-label="보기">
      {tabs.map(([id, icon, name]) => (
        <button
          type="button"
          id={"mode-" + id}
          key={id}
          aria-pressed={mode === id}
          onClick={() => switchTo(id)}
        >
          <Icon name={icon} size={16} />
          {name}
        </button>
      ))}
    </nav>
  );
}
export function Top() {
  const { doc, h, show, dirty, undo, mode } = useStudio();
  return (
    <header className="toolbar">
      <div className="brand-wrap">
        <Brand />
        <button
          id="file"
          type="button"
          className="project-name"
          onClick={() => show("file")}
          title={doc.page.title + " · 파일 메뉴"}
          aria-label={(doc.page.title || "제목 없음") + " · 파일 메뉴"}
          aria-haspopup="dialog"
        >
          <span>{doc.page.title || "제목 없음"}</span>
          {dirty && <i title="저장 전" />}
          <Icon name="down" size={16} />
        </button>
      </div>
      <Modes />
      <div className="tools">
        {mode === "edit" && (
          <div className="time-travel">
            <Btn
              label="실행 취소"
              id="undo"
              icon="undo"
              tone="plain"
              disabled={!h.past.length}
              onClick={() => undo()}
            />
            <Btn
              label="다시 실행"
              id="redo"
              icon="redo"
              tone="plain"
              disabled={!h.future.length}
              onClick={() => undo(true)}
            />
          </div>
        )}
        <Btn id="help" icon="help" label="사용 안내" tone="plain" onClick={() => show("help")} />
        <Btn icon="save" id="save" label="작업 저장" onClick={() => show("save")}>
          <span>저장</span>
        </Btn>
        <Btn icon="download" tone="primary" id="publish" onClick={() => show("share")}>
          내보내기
        </Btn>
      </div>
    </header>
  );
}
const blockName = (b: Block) =>
  "title" in b
    ? b.title
    : "text" in b
      ? b.text
      : b.kind === "metrics"
        ? "지표 " + b.items.length + "개"
        : names[b.kind];
export function Outline() {
  const { doc, activate, step, focus, show } = useStudio();
  const [drag, set] = useState("");
  const [over, target] = useState("");
  return (
    <div className="outline">
      <div className="side-head">
        <h2>페이지 구성</h2>
        <span className="muted">{doc.blocks.length} / 24</span>
      </div>
      <div className="index">
        <div className="structure">
          {(["page", "filters"] as const).map((k) => (
            <button
              type="button"
              key={k}
              data-node={k}
              aria-current={focus === k}
              onClick={() => activate(k, true)}
            >
              <Icon name={k} />
              <span>{k === "page" ? "문서와 테마" : "필터"}</span>
              {k === "filters" && <small>{doc.filters.length}</small>}
            </button>
          ))}
        </div>
        <ol className="block-list">
          {doc.blocks.map((b, i) => (
            <li
              key={b.id}
              draggable={true}
              className={(drag === b.id ? "moving " : "") + (over === b.id ? "entering" : "")}
              onDragStart={(e) => {
                set(b.id);
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", b.id);
              }}
              onDragEnd={() => {
                set("");
                target("");
              }}
              onDragOver={(e) => {
                if (drag) {
                  e.preventDefault();
                  target(b.id);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (drag) step(i, drag);
                set("");
                target("");
              }}
            >
              <button
                type="button"
                data-node={b.id}
                title={blockName(b)}
                aria-current={focus === b.id}
                onClick={() => activate(b.id, true)}
              >
                <Icon name={b.kind === "chart" ? (b.style === "line" ? "line" : "chart") : b.kind} />
                <span>{blockName(b) || names[b.kind]}</span>
                <Icon name="drag" size={15} />
              </button>
            </li>
          ))}
        </ol>
        <Btn id="add" className="block-add" icon="add" tone="pale" onClick={() => show("add")}>
          블록 추가
        </Btn>
      </div>
      <div className="resources">
        <div className="source-card">
          <div className="row">
            <div className="db-icon">
              <Icon name="data" />
            </div>
            <div>
              <h3>데이터</h3>
              <small>
                {doc.data.rows.length
                  ? nfmt(doc.data.rows.length) + "행 · " + doc.data.columns.length + "열"
                  : "연결된 자료 없음"}
              </small>
            </div>
          </div>
          <Btn id="data" icon="table" size={16} onClick={() => show("data")}>
            {doc.data.rows.length ? "데이터 관리" : "CSV 가져오기"}
          </Btn>
        </div>
        <Btn id="library" tone="plain" icon="shelf" onClick={() => show("library")}>
          기기 보관함
        </Btn>
      </div>
    </div>
  );
}
const descriptions: Record<Kind, string> = {
  metrics: "핵심 수치 최대 4개",
  chart: "막대 또는 선",
  table: "페이지와 CSV",
  header: "새 섹션의 제목",
  body: "여러 줄 텍스트",
  notice: "색으로 구분한 문장",
  divider: "가로 구분선",
};
export function Add() {
  const { insert, doc, block, close, show } = useStudio();
  return (
    <Dialog title="블록 추가" close={close}>
      <p>{block ? "선택한 블록 바로 아래에 넣습니다." : "문서 끝에 추가합니다."}</p>
      <div className="choices-grid">
        {(Object.keys(names) as Kind[]).map((k) => (
          <button
            type="button"
            className="option"
            key={k}
            id={"add-" + k}
            disabled={isData(k) && !doc.data.rows.length}
            onClick={() => insert(k)}
          >
            <i>
              <Icon name={k} />
            </i>
            <b>{names[k]}</b>
            <small>{descriptions[k]}</small>
          </button>
        ))}
      </div>
      {!doc.data.rows.length && (
        <Btn icon="upload" onClick={() => show("data")}>
          CSV를 열어 차트와 지표 사용하기
        </Btn>
      )}
    </Dialog>
  );
}
function Source() {
  const { doc, show } = useStudio();
  const [path, pick] = useState("app.py");
  const result = useMemo(() => {
    try {
      return { files: sources(project(doc, new Map())) };
    } catch (e) {
      return { error: message(e) };
    }
  }, [doc]);
  if (!result.files)
    return (
      <div className="source-error">
        <Notice error>{result.error}</Notice>
      </div>
    );
  const data = result.files[path];
  return (
    <section className="source-mode">
      <div className="source-intro">
        <div>
          <h1>Streamlit 프로젝트</h1>
          <p>전체 행 기준의 공유본입니다. 포함할 행은 내보내기에서 고릅니다.</p>
        </div>
        <Btn icon="download" id="code-export" onClick={() => show("share")}>
          프로젝트 받기
        </Btn>
      </div>
      <div className="code-panel">
        <nav aria-label="파일 선택">
          {Object.keys(result.files).map((k) => (
            <button type="button" key={k} data-source={k} aria-current={k === path} onClick={() => pick(k)}>
              <Icon name="file" size={15} />
              {k}
            </button>
          ))}
        </nav>
        <div key={path}>
          <div className="code-head">
            <b>{path}</b>
            <span>{(bytes(data) / 1024).toFixed(1)} KiB</span>
          </div>
          <pre tabIndex={0} role="region" aria-label={path} className="preview-code">
            <code>{path === "report.json" ? JSON.stringify(JSON.parse(data), null, 2) : data}</code>
          </pre>
        </div>
      </div>
      <p>
        화면에서 쓰는 열 {usedColumns(doc).length}개만 데이터 파일에 담습니다. 코드와 열 값은 이 탭에서 확인할
        수 있습니다.
      </p>
    </section>
  );
}
function Stage() {
  const { doc, mode, selected, select, focus, activate, compact, show } = useStudio();
  const [phone, shrink] = useState(false);
  const [size, measure] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const edit = mode === "edit";
  useLayoutEffect(() => {
    const el = frame.current!;
    const listener = new ResizeObserver(() => measure(el.clientWidth));
    listener.observe(el);
    return () => listener.disconnect();
  }, []);
  return (
    <div className={"stage" + (edit ? " editing" : " viewing")}>
      <div className="stage-tools">
        <span>{edit ? "편집 화면" : "미리보기"}</span>
        <div className="switch device" role="group" aria-label="보기 너비">
          <button
            type="button"
            aria-label="화면에 맞추기"
            title="화면에 맞추기"
            id="desktop"
            aria-pressed={!phone}
            onClick={() => shrink(false)}
          >
            <Icon name="laptop" size={17} />
          </button>
          <button
            type="button"
            aria-label="휴대폰 너비"
            title="휴대폰 너비"
            id="mobile"
            aria-pressed={phone}
            onClick={() => shrink(true)}
          >
            <Icon name="mobile" size={17} />
          </button>
        </div>
        {!edit ? (
          <Btn id="print" icon="paper" size={16} tone="plain" onClick={() => window.print()}>
            인쇄
          </Btn>
        ) : (
          <span>{size}px</span>
        )}
      </div>
      <div className="canvas" id="canvas">
        <div className={"sheet-wrap" + (phone ? " mobile-sheet" : "")} ref={frame}>
          <Board
            doc={doc}
            choices={selected}
            setChoices={select}
            edit={edit ? { focus, select: (id) => activate(id) } : undefined}
          />
          {edit && !doc.blocks.length && (
            <div className="empty-page">
              <Btn icon="add" onClick={() => show("add")}>
                첫 블록 추가
              </Btn>
            </div>
          )}
        </div>
        <p className="preview-foot">
          {edit && !compact
            ? "내용을 선택하면 오른쪽에서 조정할 수 있습니다."
            : "HTML 보기입니다. Streamlit의 배치는 실행 환경에 따라 달라집니다."}
        </p>
      </div>
    </div>
  );
}
function Dock() {
  const { show } = useStudio();
  return (
    <div className="dock">
      <Btn icon="list" tone="plain" id="outline" onClick={() => show("outline")}>
        구성
      </Btn>
      <Btn icon="add" tone="plain" id="insert" onClick={() => show("add")}>
        추가
      </Btn>
      <Btn icon="data" tone="plain" id="open-data" onClick={() => show("data")}>
        데이터
      </Btn>
      <Btn icon="settings" tone="pale" id="modify" onClick={() => show("properties")}>
        설정
      </Btn>
    </div>
  );
}
export function Layout() {
  const { mode, compact } = useStudio();
  const inspector = mode === "edit" && !compact;
  return (
    <main id="layout" className={"layout " + (inspector ? "columns" : "solo")} tabIndex={-1}>
      {inspector && (
        <aside className="left">
          <Outline />
        </aside>
      )}
      {mode === "source" ? <Source /> : <Stage />}
      {inspector && (
        <aside className="right">
          <Inspector />
        </aside>
      )}
      {mode === "edit" && compact && <Dock />}
    </main>
  );
}

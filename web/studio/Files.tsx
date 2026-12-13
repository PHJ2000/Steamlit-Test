import { useEffect, useMemo, useRef, useState } from "react";
import { validate, parse } from "../core/validation";
import { blank, examples } from "../core/examples";
import { application, standalone } from "../core/publish";
import { project } from "../core/math";
import { utf8, encode, limits, bytes, nfmt, message, expect, usedColumns } from "../core/types";
import type { Sheet } from "../core/types";
import { download } from "../core/io";
import * as vault from "./vault";
import type { Item } from "./vault";
import { Btn, Icon, Dialog, Notice } from "./ui";
import { useStudio } from "./ctx";

export function Share() {
  const { doc, selected, close, show } = useStudio();
  const [scope, choose] = useState<"all" | "selection">(selected.size ? "selection" : "all");
  const result = useMemo(() => {
    try {
      const sheet = project(validate(doc), scope === "selection" ? selected : new Map());
      return { sheet: validate(sheet, true) };
    } catch (e) {
      return { error: message(e) };
    }
  }, [doc, scope, selected]);
  const [approved, check] = useState(false);
  const [error, fail] = useState("");
  function save(kind: "streamlit" | "html") {
    if (!result.sheet) return;
    try {
      if (kind === "html")
        download("Charim-report.html", standalone(result.sheet), "text/html;charset=utf-8");
      else download("Charim-app.zip", application(result.sheet), "application/zip");
      fail("");
    } catch (e) {
      fail(message(e));
    }
  }
  const rows = result.sheet?.data.rows.length ?? 0;
  const blocked = !result.sheet || (!!rows && !approved);
  const fields = usedColumns(doc);
  const unused = doc.data.columns.filter((k) => !fields.includes(k));
  return (
    <Dialog
      title="보고서 내보내기"
      close={close}
      wide
      actions={
        <>
          <Btn onClick={close} tone="plain">
            닫기
          </Btn>
          <Btn icon="download" id="get-html" disabled={blocked} onClick={() => save("html")}>
            HTML 받기
          </Btn>
          <Btn icon="code" id="get-zip" tone="primary" disabled={blocked} onClick={() => save("streamlit")}>
            Streamlit ZIP 받기
          </Btn>
        </>
      }
    >
      <div className="choice-pair">
        <div className="summary-card">
          <h3>
            <Icon name="eye" />
            독립 HTML
          </h3>
          <p>한 파일로 보관하고 필터와 차트를 브라우저에서 조작합니다.</p>
        </div>
        <div className="summary-card">
          <h3>
            <Icon name="code" />
            Streamlit 앱
          </h3>
          <p>Python 코드, 공유 데이터, 설정, 의존성 목록과 실행 설명서입니다.</p>
        </div>
      </div>
      {!!selected.size && (
        <>
          <div className="switch" role="group" aria-label="공유할 행">
            <button
              type="button"
              id="use-picked"
              aria-pressed={scope === "selection"}
              onClick={() => {
                choose("selection");
                check(false);
              }}
            >
              현재 필터 행만
            </button>
            <button
              type="button"
              id="use-all"
              aria-pressed={scope === "all"}
              onClick={() => {
                choose("all");
                check(false);
              }}
            >
              모든 행
            </button>
          </div>
          {scope === "selection" && (
            <p>
              {[...selected].map(([k, v]) => k + " = " + (v || "빈 값")).join(" · ")} 조건으로 잘라서
              담습니다. 제목과 본문도 범위에 맞게 수정했는지 확인하세요.
            </p>
          )}
        </>
      )}
      <Notice error>{error || result.error}</Notice>
      {result.sheet && (
        <>
          <div className="scope">
            <h3>
              내보낼 원본 값{" "}
              <b id="scope-size">
                {nfmt(rows)}행 · {fields.length}열
              </b>
            </h3>
            {fields.length > 0 && (
              <div className="tags">
                {fields.map((f) => (
                  <b key={f}>{f}</b>
                ))}
              </div>
            )}
            {unused.length > 0 && <small>제외한 열　{unused.join(", ")}</small>}
            {rows > 0 ? (
              <p>
                표가 일부 행만 보이거나 CSV 버튼을 숨겨도 파일을 받은 사람은 포함된 행별 값을 모두 읽을 수
                있습니다.
              </p>
            ) : (
              <p>본문과 페이지 설정만 들어갑니다. 데이터 행을 담지 않습니다.</p>
            )}
          </div>
          {rows > 0 && (
            <label className="tick approve">
              <input
                id="consent"
                type="checkbox"
                checked={approved}
                onChange={(e) => check(e.target.checked)}
              />
              포함할 열과 행, 문구의 공유 범위를 확인했습니다.
            </label>
          )}
          <small>
            로컬에 파일로 저장합니다. 플랫폼에 업로드하거나 게시하지 않습니다. 전체 편집 자료는 별도로{" "}
            <button type="button" className="link" onClick={() => show("save")}>
              작업 저장
            </button>
            에서 받으세요.
          </small>
        </>
      )}
    </Dialog>
  );
}
export function Files() {
  const { show, close, load, dirty } = useStudio();
  const [error, fail] = useState("");
  const [pending, accept] = useState<Sheet | null>(null);
  const [working, set] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  async function read(file: File) {
    accept(null);
    fail("");
    set(true);
    try {
      expect(file.size <= limits.json, "작업 JSON은 최대 4 MiB입니다.");
      accept(parse(utf8(new Uint8Array(await file.arrayBuffer()))));
    } catch (e) {
      fail(message(e));
    } finally {
      set(false);
    }
  }
  return (
    <Dialog title="문서 열기" close={close} busy={working}>
      {dirty && (
        <Notice>
          현재 작업에 저장하지 않은 변경이 있습니다.{" "}
          <button className="link" type="button" onClick={() => show("save")}>
            먼저 저장
          </button>
        </Notice>
      )}
      <div className="wrap">
        <Btn tone="primary" icon="add" id="blank" onClick={() => load(blank(), null, true)}>
          빈 문서
        </Btn>
        <Btn
          tone="pale"
          icon="upload"
          id="open-project"
          disabled={working}
          onClick={() => picker.current?.click()}
        >
          작업 JSON
        </Btn>
        <Btn icon="shelf" id="open-library" onClick={() => show("library")}>
          보관함
        </Btn>
        <Btn icon="data" id="open-csv" onClick={() => show("data")}>
          CSV
        </Btn>
      </div>
      <input
        hidden
        type="file"
        id="project-input"
        ref={picker}
        accept=".json,application/json"
        onChange={(e) => {
          const item = e.target.files?.[0];
          e.target.value = "";
          if (item) void read(item);
        }}
      />
      <Notice error>{error}</Notice>
      {pending && (
        <div className="summary-card">
          <h3>{pending.page.title}</h3>
          <p>
            블록 {pending.blocks.length}개 · {nfmt(pending.data.rows.length)}행 ·{" "}
            {pending.data.columns.length}열
          </p>
          <Btn icon="folder" tone="primary" id="restore" onClick={() => load(pending)}>
            이 문서 열기
          </Btn>
        </div>
      )}
      <h3>예제로 시작</h3>
      <div className="choice-pair">
        {Object.entries(examples).map(([k, x]) => (
          <button key={k} type="button" className="template" id={"sample-" + k} onClick={() => load(x.data)}>
            <span className={"mini " + k} aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
            <b>{x.title}</b>
            <small>{x.about}</small>
          </button>
        ))}
      </div>
      <div className="wrap">
        <Btn tone="plain" icon="help" onClick={() => show("help")}>
          사용 안내
        </Btn>
        <Btn tone="plain" icon="save" onClick={() => show("save")}>
          작업 저장
        </Btn>
      </div>
    </Dialog>
  );
}
const date = (stamp: number) =>
  new Date(stamp).toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
export function Save() {
  const { doc, header, close, saved, show, alert } = useStudio();
  const [busy, set] = useState(false);
  const [error, fail] = useState("");
  async function store(target: Item | null) {
    set(true);
    fail("");
    try {
      const card = await vault.save(doc, target);
      saved(doc, card);
      alert("기기 보관함에 저장했습니다.");
      close();
    } catch (e) {
      fail(message(e));
    } finally {
      set(false);
    }
  }
  function backup() {
    try {
      download("work.charim.json", encode(validate(doc)));
      saved(doc);
      alert("다운로드한 작업 JSON을 확인하세요.");
      close();
    } catch (e) {
      fail(message(e));
    }
  }
  return (
    <Dialog title="작업 저장" busy={busy} close={close}>
      <div className="summary-card">
        <h3>{doc.page.title || "제목 없음"}</h3>
        <p>
          블록 {doc.blocks.length}개 · {nfmt(doc.data.rows.length)}행 · {doc.data.columns.length}열 ·{" "}
          {(bytes(encode(doc)) / 1024).toFixed(1)} KiB
        </p>
      </div>
      <p>
        가져온 자료는 사용하지 않은 열까지 전부 포함합니다. 되돌리기 내역과 현재 필터 선택은 저장하지
        않습니다.
      </p>
      <Notice error>{error}</Notice>
      <div className="wrap">
        <Btn icon="download" tone="primary" id="backup" disabled={busy} onClick={backup}>
          작업 JSON 받기
        </Btn>
        {header && (
          <Btn icon="save" id="update-local" disabled={busy} onClick={() => store(header)}>
            기기 저장 갱신
          </Btn>
        )}
        <Btn icon="shelf" id="save-local" disabled={busy} onClick={() => store(null)}>
          {header ? "새 사본 보관" : "기기에 보관"}
        </Btn>
      </div>
      <small>
        기기 보관은 이 브라우저의 IndexedDB에 저장합니다. 브라우저 초기화나 파일 위치 변경으로 잃을 수 있으니
        JSON을 따로 보관하세요.
      </small>
      <Notice>
        자동 저장은 하지 않습니다. 기기와 파일에는 평문으로 보관합니다. 민감한 정보를 넣지 마세요.
      </Notice>
      <button type="button" disabled={busy} className="link" onClick={() => show("library")}>
        기기 보관함 보기
      </button>
    </Dialog>
  );
}
export function Library() {
  const { close, header, load, forget, show } = useStudio();
  const [error, fail] = useState("");
  const [entries, put] = useState<Item[]>([]);
  const [busy, set] = useState(true);
  const [version, refresh] = useState(0);
  useEffect(() => {
    let mounted = true;
    set(true);
    vault
      .list()
      .then((items) => {
        if (mounted) put(items);
      })
      .catch((e) => {
        if (mounted) fail(message(e));
      })
      .finally(() => {
        if (mounted) set(false);
      });
    return () => {
      mounted = false;
    };
  }, [version]);
  async function action(card: Item, mode: "open" | "backup" | "delete") {
    set(true);
    fail("");
    try {
      if (mode === "delete") {
        if (!confirm("기기 보관함에서 이 사본을 삭제할까요? 작업 JSON을 따로 보관했는지 확인하세요.")) return;
        await vault.erase(card);
        forget(card.id);
        refresh((n) => n + 1);
      } else {
        const { doc, meta } = await vault.load(card);
        if (mode === "backup") download("work.charim.json", encode(doc));
        else load(doc, meta);
      }
    } catch (e) {
      fail(message(e));
    } finally {
      set(false);
    }
  }
  return (
    <Dialog
      title={"기기 보관함 · " + entries.length + " / " + vault.maxDrafts}
      close={close}
      actions={
        <>
          <Btn
            disabled={busy}
            onClick={() => {
              fail("");
              refresh((n) => n + 1);
            }}
          >
            목록 갱신
          </Btn>
          <Btn onClick={() => show("file")}>문서 열기</Btn>
          <Btn tone="primary" onClick={() => show("save")}>
            현재 작업 저장
          </Btn>
        </>
      }
    >
      <Notice error>{error}</Notice>
      {!busy && !entries.length && !error && (
        <p>
          아직 보관한 파일이 없습니다. 저장에서 기기에 보관을 선택하면 여기에서 이어서 편집할 수 있습니다.
        </p>
      )}
      {entries.map((item) => (
        <div className="saved-row" key={item.id}>
          <div>
            <b>{item.title}</b>
            <small>
              {header?.id === item.id ? "편집 중 · " : ""}
              {date(item.updated)} · {item.rows}행 · 버전 {item.revision}
            </small>
          </div>
          <div className="wrap">
            <Btn disabled={busy} tone="pale" data-open={item.id} onClick={() => action(item, "open")}>
              열기
            </Btn>
            <Btn
              disabled={busy}
              icon="download"
              label="작업 JSON 받기"
              onClick={() => action(item, "backup")}
            />
            <Btn
              disabled={busy}
              icon="trash"
              className="red"
              tone="plain"
              data-delete={item.id}
              label="보관함에서 삭제"
              onClick={() => action(item, "delete")}
            />
          </div>
        </div>
      ))}
    </Dialog>
  );
}

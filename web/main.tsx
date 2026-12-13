import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { examples } from "./core/examples";
import { add, create, jump, move, patch, remove, replace, undo } from "./core/edit";
import { message } from "./core/types";
import type { Choices, Sheet } from "./core/types";
import { Context } from "./studio/ctx";
import type { Mode, Panel, Studio } from "./studio/ctx";
import { Layout, Top } from "./studio/Layout";
import { Dialogs } from "./studio/Dialogs";
import type { Item } from "./studio/vault";
const small = window.matchMedia("(max-width:1039px)");
const narrow = () => small.matches;
const first = examples.shop.data;
function scroll(name: string) {
  requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>('.sheet-wrap [data-section="' + name + '"]');
    if (!target) return;
    const bounds = target.getBoundingClientRect();
    const area = document.getElementById("canvas")!;
    const box = area.getBoundingClientRect();
    if (bounds.top < box.top + 15 || bounds.bottom > box.bottom - 15)
      area.scrollTop += bounds.top - box.top - 24;
  });
}
function App() {
  const [h, put] = useState(() => create(first, "b2"));
  const [mode, switchMode] = useState<Mode>("edit");
  const [header, link] = useState<Item | null>(null);
  const [last, snapshot] = useState<Sheet | null>(first);
  const [selected, select] = useState<Choices>(new Map());
  const [modal, show] = useState<Panel>(null);
  const [compact, resize] = useState(narrow);
  const [toast, flash] = useState({ text: "", error: false });
  const timer = useRef(0);
  const { doc, focus } = h.current;
  const block = doc.blocks.find((b) => b.id === focus);
  const dirty = last !== doc;
  const alert = (text: string, error = false) => {
    window.clearTimeout(timer.current);
    flash({ text, error });
    if (text) timer.current = window.setTimeout(() => flash({ text: "", error: false }), error ? 6600 : 2300);
  };
  const close = () => show(null);
  const activate: Studio["activate"] = (id, reveal = false) => {
    put(jump(h, id));
    show(compact ? "properties" : null);
    if (reveal) scroll(id);
  };
  const apply: Studio["apply"] = (next, at = focus, group = "") => {
    put(patch(h, next, at, group ? at + "-" + group : ""));
    if (doc.filters !== next.filters) select(new Map());
  };
  const travel = (redo = false) => {
    const n = undo(h, redo);
    put(n);
    if (n.current.doc.filters !== doc.filters) select(new Map());
    scroll(n.current.focus);
  };
  const load: Studio["load"] = (value, meta = null, changed = false) => {
    if (dirty && !confirm("저장하지 않은 변경을 버리고 문서를 열까요?")) return false;
    link(meta);
    snapshot(changed ? null : value);
    put(create(value));
    select(new Map());
    show(null);
    switchMode("edit");
    requestAnimationFrame(() => document.getElementById("canvas")?.scrollTo(0, 0));
    return true;
  };
  const context: Studio = {
    doc,
    h,
    focus,
    block,
    selected,
    select,
    header,
    dirty,
    saved: (value, item) => {
      snapshot(value);
      if (item !== undefined) link(item);
    },
    forget: (id) => {
      if (id === header?.id) {
        link(null);
        snapshot(null);
      }
    },
    load,
    modal,
    show,
    close,
    alert,
    activate,
    apply,
    adjust: (value, key) => apply(replace(doc, value), value.id, key),
    undo: travel,
    step: (to, key = focus) => {
      apply(move(doc, key, to), key);
      scroll(key);
    },
    insert: (value) => {
      try {
        const next = add(doc, focus, value);
        apply(next.doc, next.focus);
        show(compact ? "properties" : null);
        scroll(next.focus);
      } catch (e) {
        close();
        alert(message(e), true);
      }
    },
    remove: () => {
      const next = remove(doc, focus);
      apply(next.doc, next.focus);
      close();
      alert("블록을 삭제했습니다. 실행 취소로 되돌릴 수 있습니다.");
    },
    mode,
    switchTo: switchMode,
    compact,
  };
  useEffect(() => {
    const cb = () => {
      resize(narrow());
      show((m) => (m === "properties" || m === "outline" ? null : m));
    };
    small.addEventListener("change", cb);
    return () => small.removeEventListener("change", cb);
  }, []);
  useEffect(() => {
    document.title = (dirty ? "• " : "") + (doc.page.title || "제목 없음") + " · 차림";
    const leave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    if (dirty) window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [doc.page.title, dirty]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.isComposing || modal || e.altKey) return;
      if (e.code === "KeyS") {
        e.preventDefault();
        show("save");
        return;
      }
      if (
        mode === "edit" &&
        e.code === "KeyZ" &&
        !(e.target as HTMLElement)?.closest?.("input,textarea,select")
      ) {
        e.preventDefault();
        travel(e.shiftKey);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return (
    <Context.Provider value={context}>
      <a href="#layout" className="skip">
        작업 영역으로 이동
      </a>
      <Top />
      <Layout />
      {modal && <Dialogs key={modal} />}
      <div className={"toast" + (toast.error ? " warning" : "")} role="status" hidden={!toast.text}>
        {toast.text}
      </div>
    </Context.Provider>
  );
}
createRoot(document.querySelector("#root")!).render(<App />);

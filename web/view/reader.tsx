import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { Choices, Sheet } from "../core/types";
import { message, utf8 } from "../core/types";
import { parse } from "../core/validation";
import { Board } from "./Board";

function Report({ doc }: { doc: Sheet }) {
  const [choices, set] = useState<Choices>(new Map());
  return (
    <>
      <nav className="reader-bar" aria-label="보고서">
        <a href="#contents">본문으로 이동</a>
        <button type="button" onClick={() => window.print()} aria-label="현재 화면 인쇄">
          인쇄
        </button>
      </nav>
      <main id="contents" tabIndex={-1}>
        <Board doc={doc} choices={choices} setChoices={set} />
      </main>
      <details className="reader-notice">
        <summary>차림 1.0 · 구성 요소 고지</summary>
        <p>이 문서는 데이터를 포함합니다. 이 파일을 받은 사람은 포함된 열의 원본 값을 확인할 수 있습니다.</p>
        <pre>{__READER_NOTICES__}</pre>
      </details>
    </>
  );
}
const root = document.querySelector("#root")!;
try {
  const encoded = document.querySelector("#model")!.textContent!.trim();
  const doc = parse(utf8(Uint8Array.from(atob(encoded), (s) => s.charCodeAt(0))), true);
  document.title = doc.page.title;
  document.documentElement.dataset.mode = doc.page.mode;
  createRoot(root).render(<Report doc={doc} />);
} catch (error) {
  root.textContent = message(error);
}

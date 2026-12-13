import type { Sheet } from "../core/types";
import { encode, expect, InputError } from "../core/types";
import { parse, validate } from "../core/validation";
export type Key = { id: string; revision: number };
export type Item = Key & { title: string; updated: number; rows: number; blocks: number };
export type Entry = { meta: Item; doc: Sheet };
export const maxDrafts = 12;
const unavailable = "이 환경에서 기기 보관함을 열 수 없습니다. 작업 JSON으로 저장하세요.";
const changed =
  "다른 탭에서 이 문서를 변경하거나 지웠습니다. 작업을 새 사본으로 보관하거나 JSON으로 저장하세요.";
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    let done = false;
    let op: IDBOpenDBRequest;
    try {
      op = indexedDB.open("charim-drafts", 1);
    } catch {
      reject(new InputError(unavailable));
      return;
    }
    const timer = window.setTimeout(() => {
      done = true;
      reject(new InputError(unavailable));
    }, 5000);
    op.onupgradeneeded = () => {
      op.result.createObjectStore("cards", { keyPath: "id" });
      op.result.createObjectStore("bodies");
    };
    op.onsuccess = () => {
      window.clearTimeout(timer);
      if (done) op.result.close();
      else {
        op.result.onversionchange = () => op.result.close();
        resolve(op.result);
      }
    };
    op.onerror = () => {
      window.clearTimeout(timer);
      reject(new InputError(unavailable));
    };
  });
}
async function run<T>(
  write: boolean,
  action: (
    cards: IDBObjectStore,
    bodies: IDBObjectStore,
    set: (out: T) => void,
    fail: (m: string) => void,
  ) => void,
) {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      let data: T;
      const tx = db.transaction(["cards", "bodies"], write ? "readwrite" : "readonly");
      let error: string | undefined;
      tx.oncomplete = () => resolve(data);
      tx.onabort = () =>
        reject(
          new InputError(
            error || "보관함을 수정하지 못했습니다. 기기 저장 공간을 확인하고 작업 JSON으로 백업하세요.",
          ),
        );
      action(
        tx.objectStore("cards"),
        tx.objectStore("bodies"),
        (v) => {
          data = v;
        },
        (m) => {
          error = m;
          tx.abort();
        },
      );
    });
  } finally {
    db.close();
  }
}
export async function list() {
  return run<Item[]>(false, (cards, _, set) => {
    const all = cards.getAll();
    all.onsuccess = () => set(all.result.sort((a, b) => b.updated - a.updated));
  });
}
export async function load(key: Key): Promise<Entry> {
  const item = await run<{ meta: Item; raw: string }>(false, (cards, bodies, set, fail) => {
    const meta = cards.get(key.id),
      text = bodies.get(key.id);
    text.onsuccess = () => {
      if (!meta.result || meta.result.revision !== key.revision) {
        fail(changed);
        return;
      }
      set({ meta: meta.result, raw: text.result });
    };
  });
  expect(typeof item.raw === "string", "저장된 기록을 읽지 못했습니다.");
  return { meta: item.meta, doc: parse(item.raw) };
}
export async function save(doc: Sheet, target: Key | null) {
  const raw = encode(validate(doc));
  const id =
    target?.id ??
    [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, "0")).join("");
  return run<Item>(true, (cards, bodies, set, fail) => {
    const count = cards.count(),
      q = cards.get(id);
    q.onsuccess = () => {
      if (target ? !q.result || q.result.revision !== target.revision : !!q.result) {
        fail(changed);
        return;
      }
      if (!target && count.result >= maxDrafts) {
        fail("보관함 12칸이 모두 찼습니다. 작업 JSON을 백업한 뒤 자리를 비우세요.");
        return;
      }
      const meta = {
        id,
        title: doc.page.title,
        revision: (target?.revision ?? 0) + 1,
        updated: Date.now(),
        rows: doc.data.rows.length,
        blocks: doc.blocks.length,
      };
      cards.put(meta);
      bodies.put(raw, id);
      set(meta);
    };
  });
}
export async function erase(key: Key) {
  return run<void>(true, (cards, bodies, set, fail) => {
    const q = cards.get(key.id);
    q.onsuccess = () => {
      if (!q.result || q.result.revision !== key.revision) {
        fail(changed);
        return;
      }
      cards.delete(key.id);
      bodies.delete(key.id);
      set(undefined);
    };
  });
}

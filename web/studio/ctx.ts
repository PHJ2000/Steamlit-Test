import { createContext, useContext } from "react";
import type { Sheet, Choices, Block } from "../core/types";
import type { History } from "../core/edit";
import type { Item } from "./vault";
export type Panel =
  | "file"
  | "add"
  | "properties"
  | "outline"
  | "data"
  | "help"
  | "save"
  | "share"
  | "library"
  | "remove"
  | null;
export type Mode = "edit" | "preview" | "source";
export type Studio = {
  doc: Sheet;
  h: History;
  focus: string;
  block?: Block;
  selected: Choices;
  select: (s: Choices) => void;
  header: Item | null;
  dirty: boolean;
  saved: (doc: Sheet, card?: Item | null) => void;
  forget: (id: string) => void;
  load: (doc: Sheet, header?: Item | null, changed?: boolean) => boolean;
  modal: Panel;
  show: (target: Panel) => void;
  close: () => void;
  alert: (msg: string, error?: boolean) => void;
  activate: (id: string, scroll?: boolean) => void;
  apply: (doc: Sheet, focus?: string, group?: string) => void;
  adjust: (b: Block, batch?: string) => void;
  undo: (redo?: boolean) => void;
  step: (to: number, key?: string) => void;
  insert: (kind: Block["kind"] | Block) => void;
  remove: () => void;
  mode: Mode;
  switchTo: (m: Mode) => void;
  compact: boolean;
};
export const Context = createContext<Studio | null>(null);
export function useStudio() {
  return useContext(Context)!;
}

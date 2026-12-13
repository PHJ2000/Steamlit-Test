import { useLayoutEffect, useRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

const paths = {
  undo: "M9 5 4 10l5 5M4 10h10a6 6 0 0 1 6 6v3",
  redo: "m15 5 5 5-5 5m5-5H10a6 6 0 0 0-6 6v3",
  up: "m6 14 6-6 6 6",
  down: "m6 9 6 6 6-6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  upload: "M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5",
  download: "M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5",
  add: "M12 4v16M4 12h16",
  close: "m5 5 14 14M19 5 5 19",
  duplicate: "M9 9h11v12H9zM5 16H3V3h12v2",
  file: "M5 3h9l5 5v13H5zM14 3v5h5M9 13h6m-6 4h4",
  save: "M4 3h13l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8",
  settings: "M3 7h5m4 0h9M3 17h10m4 0h4M8 4h4v6H8zm5 10h4v6h-4z",
  trash: "M3 6h18m-6 0V3H9v3M6 6l1 15h10l1-15m-8 5v6m4-6v6",
  eye: "M2 12q10-15 20 0Q12 27 2 12Zm7 0a3 3 0 1 1 6 0 3 3 0 1 1-6 0",
  code: "m7 6-5 6 5 6m10-12 5 6-5 6M14 4l-4 16",
  edit: "M4 15 16 3l5 5L9 20l-6 1zM13 6l5 5",
  copy: "M8 3h9l4 4v12H8zM3 8v13h12",
  check: "M4 12l5 5L20 6",
  list: "M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1",
  laptop: "M3 4h18v13H3zM9 20h6",
  mobile: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm3 16h2",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 0 1 6 0c0 2-3 2-3 4.5M12 17h.01",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 11v5m0-9v.3",
  paper: "M6 9V3h12v6M6 17H3V9h18v8h-3m-12-3h12v7H6z",
  page: "M3 4h18v16H3zM3 10h18M7 14h5",
  header: "M5 4v16M19 4v16M5 12h14",
  body: "M4 5h16M4 10h12M4 15h16M4 20h9",
  notice: "M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM12 8v3m0 3v.2",
  divider: "M3 12h18",
  metrics: "M4 4h16v16H4zM7 15l4-5 3 2 3-4",
  chart: "M3 20h18M6 16v-5m6 5V4m6 12V8",
  line: "M3 20h18M3 15l6-7 5 4 7-8",
  table: "M3 4h18v16H3zM3 10h18M3 15h18M10 10v10",
  filters: "M3 4h18l-7 9v6l-4 2v-8z",
  shelf: "M3 3h18v6H3zm2 6v12h14V9m-9 5h4",
  data: "M4 6a8 3 0 1 1 16 0A8 3 0 1 1 4 6Zm0 0v12a8 3 0 0 0 16 0V6m-16 6a8 3 0 0 0 16 0",
  drag: "M8 5h.2M16 5h.2M8 12h.2M16 12h.2M8 19h.2M16 19h.2",
  palette: "M12 2a10 10 0 1 0 0 20c3 0 3-2 2-4s2-3 4-3c7 0 4-13-6-13ZM7 11h.3M10 7h.3m5 0h.3m2.7 4h.3",
  lock: "M5 10h14v10H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v2",
  folder: "M3 5h7l2 3h9v12H3z",
};
export type IconName = keyof typeof paths;
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "drag" ? 3 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
        <path fill="#8d78f7" d="M2 7q0-4 4-4h14l-6 8H2Z" />
        <path fill="#553ad3" d="M2 12.5h12L23 3h7l-12.5 15H2Z" />
        <path fill="#24184e" d="M2 20h16l11-12v9L18 29H6q-4 0-4-4Z" />
      </svg>
      <span>차림</span>
    </div>
  );
}
type Button = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: IconName;
  end?: IconName;
  label?: string;
  tone?: "line" | "plain" | "primary" | "pale" | "danger";
  size?: number;
};
export function Btn({ icon, end, label, tone = "line", size, children, className = "", ...props }: Button) {
  return (
    <button
      type="button"
      className={`ui-btn ${tone} ${!children ? "only" : ""} ${className}`}
      title={label}
      aria-label={label}
      {...props}
    >
      {icon && <Icon name={icon} size={size} />}
      {children}
      {end && <Icon name={end} size={size} />}
    </button>
  );
}
export function Dialog({
  title,
  close,
  children,
  actions,
  wide = false,
  busy = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  actions?: ReactNode;
  wide?: boolean;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      className={wide ? "wide" : ""}
      aria-busy={busy}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="dialog-top">
        <h2 id="dialog-title">{title}</h2>
        <Btn id="dismiss" tone="plain" label="닫기" icon="close" onClick={close} disabled={busy} />
      </div>
      <div className="dialog-body">{children}</div>
      {actions && <div className="dialog-end">{actions}</div>}
    </dialog>
  );
}
export function Notice({ error, children }: { error?: boolean; children: ReactNode }) {
  return children ? (
    <div className={"feedback " + (error ? "warning" : "")} role={error ? "alert" : "note"}>
      <Icon name="info" size={17} />
      <div>{children}</div>
    </div>
  ) : null;
}

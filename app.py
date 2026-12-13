"""차림 보고서 · 실행은 프로젝트 폴더에서 streamlit run app.py"""

from __future__ import annotations

import html
import string
from pathlib import Path

import streamlit as st

import charim as model

ROOT = Path(__file__).resolve().parent
PUNCT = str.maketrans({ch: f"&#{ord(ch)};" for ch in string.punctuation})


def plain(value: str) -> str:
    """Disable Markdown links, directives and embedded images in document text."""
    return value.translate(PUNCT).replace("\n", "  \n")


def render_table(title: str, columns: list[str], rows: model.Rows):
    # Only constant CSS and HTML. Data cells, headings and labels are escaped.
    top = "".join('<th scope="col">' + html.escape(c) + "</th>" for c in columns)
    body = "".join(
        "<tr>" + "".join("<td>" + html.escape(v) + "</td>" for v in r) + "</tr>" for r in rows
    )
    st.html(
        """<style>
        .charim-scroll {overflow:auto;max-height:34rem;border:1px solid #8886;border-radius:.6rem}
        .charim-grid {min-width:100%;color:inherit;border-spacing:0;font:inherit;font-size:.91rem}
        .charim-grid th,.charim-grid td {text-align:left;vertical-align:top;padding:.65rem .85rem;
          border-bottom:1px solid #8884;min-width:6rem;max-width:24rem;overflow-wrap:anywhere;white-space:pre-wrap}
        .charim-grid th {background:#8881}
        .charim-grid tr:last-child td{border-bottom:0}
        </style>"""
        + '<div tabindex="0" role="region" class="charim-scroll" aria-label="'
        + html.escape(title)
        + '">'
        + '<table class="charim-grid"><thead><tr>'
        + top
        + "</tr></thead><tbody>"
        + body
        + "</tbody></table></div>"
    )


def render_rows(block: model.Object, data: model.Object, active: model.Rows):
    columns = block["columns"]
    subset = model.subset(data["columns"], active, columns)
    st.subheader(plain(block["title"]), anchor=False)
    if not subset:
        st.caption("표시할 행이 없습니다.")
        return
    size = block["size"]
    pages = (len(subset) + size - 1) // size
    selected = 1
    if pages > 1:
        selected = st.selectbox(
            "표 페이지",
            list(range(1, pages + 1)),
            key="page_" + block["id"],
            format_func=lambda n: f"{n} / {pages}",
            width=170,
        )
    first = (selected - 1) * size
    render_table(block["title"], columns, subset[first : first + size])
    st.caption(f"{first + 1:,}–{min(first + size, len(subset)):,} / {len(subset):,}행")
    if block["download"]:
        st.download_button(
            "선택한 행 CSV",
            model.csv_table(columns, subset),
            file_name="data-" + block["id"] + ".csv",
            mime="text/csv",
            key="csv_" + block["id"],
            on_click="ignore",
        )


def render_chart(block: model.Object, data: model.Object, active: model.Rows, accent: str):
    measure = block["measure"]
    series = model.chart(data["columns"], active, block)
    points = series["points"]
    with st.container(border=True):
        st.subheader(plain(block["title"]), anchor=False)
        st.caption(
            plain(block["category"] + " · " + measure["label"] + " · " + model.OPS[measure["op"]])
        )
        if not points:
            st.caption("표시할 숫자가 없습니다.")
            return
        rows = [
            {
                "key": p["key"],
                "display": p["display"],
                "value": int(p["scaled"]) / 10 ** measure["places"],
                "pos": i,
            }
            for i, p in enumerate(points)
        ]
        style = block["style"]
        mark = (
            {"type": "line", "point": {"size": 70, "filled": True}, "strokeWidth": 3}
            if style == "line"
            else {"type": "bar", "cornerRadiusEnd": 5, "width": {"band": 0.62}}
        )
        values = [entry["value"] for entry in rows]
        domain = [min(0, *values), max(0, *values)]
        if domain == [0, 0]:
            domain = [0, 1]
        spec = {
            "mark": {**mark, "color": accent},
            "encoding": {
                "x": {
                    "field": "key",
                    "type": "ordinal",
                    "sort": None,
                    "title": None,
                    "axis": {"labelAngle": 0, "labelLimit": 82, "labelOverlap": True},
                },
                "y": {
                    "field": "value",
                    "type": "quantitative",
                    "scale": {"zero": True, "domain": domain, "nice": True},
                    "stack": None,
                    "title": None,
                    "axis": {"format": "~s", "tickCount": 5},
                },
                **({"order": {"field": "pos", "type": "quantitative"}} if style == "line" else {}),
                "tooltip": [
                    {"field": "key", "type": "nominal", "title": "범주"},
                    {"field": "display", "type": "nominal", "title": "값"},
                ],
            },
            "config": {
                "view": {"stroke": None},
                "axis": {
                    "labelColor": (
                        "#444253" if accent in [t[0] for t in model.THEMES.values()] else "#d2d1e0"
                    ),
                    "labelFontSize": 12,
                },
            },
        }
        st.vega_lite_chart(
            {**spec, "data": {"values": rows}},
            width="stretch",
            height=248,
            alt=block["title"],
            key="plot_" + block["id"],
        )
        with st.expander(
            f"수치 보기 · {len(points)} / {series['total']}개 범주", key="values_" + block["id"]
        ):
            if series["missing"]:
                st.caption("숫자가 없는 범주는 제외했습니다.")
            render_table(
                block["title"],
                [block["category"], measure["label"]],
                [[p["key"], p["display"]] for p in points],
            )


def choose(doc: model.Object) -> dict[str, str]:
    filters = doc["filters"]
    chosen = {}
    if filters:
        cols = st.columns(len(filters))
        for i, (field, col) in enumerate(zip(filters, cols, strict=True)):
            values = model.filter_values(doc, field)

            def fmt(n, values=values):
                return "전체" if n == 0 else model.label(values[n - 1])

            sel = col.selectbox(
                plain(field), range(len(values) + 1), format_func=fmt, key="choice_" + str(i)
            )
            if sel:
                chosen[field] = values[sel - 1]
    return chosen


def main():
    try:
        doc = model.load(ROOT / "report.json", public=True)
    except (OSError, model.Invalid):
        st.error(
            "report.json을 확인하세요. 차림에서 다시 내보내거나 python charim.py check report.json으로 검사하세요."
        )
        return
    p = doc["page"]
    data = doc["data"]
    accent = model.THEMES[p["theme"]][int(p["mode"] == "dark")]
    st.set_page_config(page_title=p["title"], layout="wide" if p["wide"] else "centered")
    st.html("""<style>
        [data-testid="stCaptionContainer"] {opacity:.84!important}
        [data-testid="stMetricValue"]>div {white-space:normal; overflow-wrap:anywhere}
        .stMainBlockContainer {padding-top:4rem}
        </style>""")
    if p["wide"]:
        st.html("<style>.stMainBlockContainer {max-width:74rem}</style>")
    if p["kicker"]:
        st.caption(plain(p["kicker"]))
    st.title(plain(p["title"]), anchor=False)
    if p["description"]:
        st.write(plain(p["description"]))
    selected = choose(doc)
    active = model.selected(doc, selected)
    if doc["filters"]:
        st.caption(f"선택 {len(active):,} / {len(data['rows']):,}행")
        if not active:
            st.warning("조건에 맞는 데이터가 없습니다. 필터를 바꿔 보세요.")
    for b in doc["blocks"]:
        kind = b["kind"]
        if kind == "header":
            st.header(plain(b["text"]), anchor=False)
        elif kind == "body":
            st.write(plain(b["text"]))
        elif kind == "notice":
            st.info(plain(b["text"]))
        elif kind == "divider":
            st.divider()
        elif kind == "metrics":
            values = [model.display(model.aggregate(data["columns"], active, m), m) for m in b["items"]]
            for col, m, value in zip(st.columns(len(b["items"])), b["items"], values, strict=True):
                col.metric(plain(m["label"]), value, border=True)
        elif kind == "chart":
            render_chart(b, data, active, accent)
        elif kind == "table":
            render_rows(b, data, active)
    if p["footer"]:
        st.divider()
        st.caption(plain(p["footer"]))


if __name__ == "__main__":
    main()

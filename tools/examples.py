"""Generate original, entirely fictional starting points for the editor."""

import argparse
import csv
import io
import json
from pathlib import Path

import charim


def page(title, kicker="", description="", footer="", theme="iris"):
    return {
        "title": title,
        "kicker": kicker,
        "description": description,
        "footer": footer,
        "theme": theme,
        "mode": "light",
        "wide": True,
    }


def metric(name, op="sum", field=None, unit="", places=0):
    return {
        "label": name,
        "op": op,
        "field": field if field is not None else name,
        "places": places,
        "unit": unit,
    }


def entry(kind, **values):
    return {"kind": kind, **values}


def doc(meta, blocks, filters=None, columns=None, rows=None):
    return charim.validate(
        {
            "format": charim.VERSION,
            "page": meta,
            "data": {"columns": columns or [], "rows": rows or []},
            "filters": filters or [],
            "blocks": [{**b, "id": "b" + str(i)} for i, b in enumerate(blocks, 1)],
        },
        public=True,
    )


def shop():
    columns = ["요일", "지점", "분야", "판매량", "매출", "주문"]
    rows = []
    for i, day in enumerate("월화수목금토일"):
        for j, branch in enumerate(["연남", "서촌"]):
            for k, (name, price) in enumerate([("소설", 16800), ("에세이", 15200), ("인문", 18100)]):
                n = (
                    round([11, 14, 12, 18, 23, 30, 24][i] * [1, 0.78][j] * [1, 0.71, 0.53][k])
                    + (i * 5 + j * 7 + k * 3) % 5
                )
                orders = round(n * 0.84)
                rows.append([day + "요일", branch, name, str(n), str(n * price), str(orders)])
    m = metric("판매량", unit="권")
    return doc(
        page(
            "작은숲 책방 주간 보고서",
            "작은숲   /   6월 3주",
            "요일별 판매 흐름과 두 지점의 실적을 살펴보세요.",
            "차림 연습용으로 만든 가상 판매 기록입니다. 금액은 원 단위입니다.",
        ),
        [
            entry(
                "metrics",
                items=[m, metric("매출", unit="원"), metric("주문 수", field="주문", unit="건")],
            ),
            entry(
                "chart",
                title="요일별 판매량",
                measure=m,
                category="요일",
                style="bar",
                order="source",
                limit=7,
            ),
            entry(
                "notice",
                text="지점과 분야를 바꾸면 모든 지표와 표가 함께 바뀝니다. 수량은 판매된 책을, 주문은 분야별 결제 건수를 셉니다.",
            ),
            entry(
                "chart",
                title="분야별 매출",
                measure=metric("매출", unit="원"),
                category="분야",
                style="bar",
                order="desc",
                limit=3,
            ),
            entry("table", title="판매 내역", columns=columns.copy(), size=10, download=True),
        ],
        ["지점", "분야"],
        columns,
        rows,
    )


def club():
    columns = ["회차", "모임", "주제", "참석", "만족도"]
    topics = ["첫 만남", "색과 빛", "도시 관찰", "선 그리기", "흑백", "이야기", "편집", "작은 전시"]
    rows = []
    for i, topic in enumerate(topics):
        for j, group in enumerate(["토요일", "일요일"]):
            rows.append(
                [
                    f"{i + 1}회",
                    group,
                    topic,
                    str((14 + i * 7 + j * 4) % 9 + 12),
                    str((37 + (i * 4 + j * 3) % 12) / 10),
                ]
            )
    n = metric("평균 만족도", "mean", "만족도", "점", 2)
    return doc(
        page(
            "그림 모임 돌아보기",
            "주말의 화실",
            "여덟 번의 모임을 함께한 분들의 기록입니다.",
            "회차별 설문 평균에 같은 가중치를 줍니다. 5점 척도의 가상 데이터입니다.",
            "sea",
        ),
        [
            entry(
                "metrics",
                items=[
                    metric("누적 참석", field="참석", unit="명"),
                    n,
                    metric("진행 횟수", "count", "", "회"),
                ],
            ),
            entry(
                "chart",
                title="회차별 만족도",
                measure=n,
                category="회차",
                style="line",
                order="source",
                limit=8,
            ),
            entry("header", text="다음 모임을 준비하며"),
            entry(
                "body",
                text="참여 인원과 만족도를 함께 살펴보세요.\n다음 기수에 더 듣고 싶은 주제를 골라 보세요.",
            ),
            entry("divider"),
            entry("table", title="모임별 설문 요약", columns=columns.copy(), size=5, download=False),
        ],
        ["모임"],
        columns,
        rows,
    )


def letter():
    p = page(
        "우리 동네 기록 수업",
        "산책자 모임   /   공개 워크숍",
        "가까운 골목에서 시작하는 세 번의 글쓰기 모임",
        "수업 구성을 연습하기 위한 가상의 초대장입니다.",
        "berry",
    )
    p["wide"] = False
    return doc(
        p,
        [
            entry("header", text="익숙한 길을 천천히 걸어요"),
            entry(
                "body",
                text="평소 지나쳤던 간판 하나를 고릅니다. 글자의 모양과 벽의 색을 관찰하고, 처음 보는 사람에게 엽서를 쓰듯 묘사합니다.",
            ),
            entry(
                "notice",
                text="토요일 오전 10시 · 동네 도서관 2층\n메모할 도구와 편한 신발을 준비해 주세요.",
            ),
            entry("divider"),
            entry("header", text="세 번의 만남"),
            entry(
                "body",
                text="첫째 주  ·  산책 경로 그리기\n둘째 주  ·  간판과 소리 기록하기\n셋째 주  ·  한 편의 산책 편지 완성하기",
            ),
        ],
    )


def hello():
    return doc(
        page("Test Title"), [entry("header", text="Test Header"), entry("body", text="Hello, World!!")]
    )


def files():
    docs = {"shop": shop(), "club": club(), "letter": letter(), "hello": hello()}
    yield "report.json", charim.encode(docs["shop"])
    for key, v in docs.items():
        if key != "shop":
            yield "examples/" + key + ".json", charim.encode(v)
        if v["data"]["rows"]:
            buf = io.StringIO(newline="")
            csv.writer(buf, lineterminator="\n").writerows([v["data"]["columns"], *v["data"]["rows"]])
            yield "examples/" + key + ".csv", buf.getvalue().encode()
    yield "web/assets/themes.json", (json.dumps(charim.THEMES, indent=2) + "\n").encode()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for name, data in files():
        dst = Path(name)
        if args.check:
            if dst.read_bytes() != data:
                raise SystemExit("예제 변경 " + name)
        else:
            dst.write_bytes(data)

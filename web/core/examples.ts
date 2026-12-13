import shop from "../../report.json";
import club from "../../examples/club.json";
import letter from "../../examples/letter.json";
import hello from "../../examples/hello.json";
import type { Sheet } from "./types";
import { validate } from "./validation";
export const examples = {
  shop: { title: "책방 주간 보고서", about: "매출과 수량, 막대 차트와 표 · 42행", data: validate(shop) },
  club: { title: "그림 모임 돌아보기", about: "회차별 만족도, 선 차트와 설문 · 16행", data: validate(club) },
  letter: { title: "워크숍 초대장", about: "소제목과 본문, 강조 문장 중심의 구성", data: validate(letter) },
  hello: { title: "Hello, World!!", about: "처음 세 가지 명령으로 만든 원본 예제", data: validate(hello) },
};
export type Example = keyof typeof examples;
export function blank(): Sheet {
  return {
    format: "charim/1",
    page: {
      title: "제목 없는 문서",
      kicker: "",
      description: "",
      footer: "",
      theme: "iris",
      mode: "light",
      wide: true,
    },
    filters: [],
    blocks: [],
    data: { columns: [], rows: [] },
  };
}

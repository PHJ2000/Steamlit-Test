import { strToU8, zipSync } from "fflate";
import app from "../../app.py";
import model from "../../charim.py";
import lock from "../../requirements.txt";
import config from "../../.streamlit/config.toml";
import { colors, expect, encode } from "./types";
import type { Sheet } from "./types";
import { validate } from "./validation";

function base64(value: string) {
  const bytes = strToU8(value),
    parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192)
    parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return btoa(parts.join(""));
}
export function standalone(shared: Sheet) {
  const text = base64(encode(validate(shared, true)));
  const parts = __READER__.split("%%CHARIM_DOCUMENT%%");
  expect(parts.length === 2, "보고서 템플릿을 확인하세요.");
  return parts[0] + text + parts[1];
}
function settings(doc: Sheet) {
  const dark = doc.page.mode === "dark";
  return (
    config.split("[theme]")[0] +
    "[theme]\n" +
    'base = "' +
    doc.page.mode +
    '"\n' +
    'primaryColor = "' +
    colors(doc.page) +
    '"\n' +
    'backgroundColor = "' +
    (dark ? "#191b24" : "#ffffff") +
    '"\n' +
    'secondaryBackgroundColor = "' +
    (dark ? "#232633" : "#f5f6fa") +
    '"\n' +
    'textColor = "' +
    (dark ? "#f1f2fa" : "#222637") +
    '"\n'
  );
}
const quickstart = `# 차림으로 만든 Streamlit 보고서

Python 3.12를 설치한 뒤 압축을 푼 프로젝트 폴더에서 실행하세요. 가상 환경을 추천합니다. 패키지 설치에는 인터넷 연결 또는 준비된 패키지가 필요합니다.

    python -m venv .venv
    . .venv/bin/activate
    python -m pip install -r requirements.txt
    python charim.py check report.json
    python -m streamlit run app.py

Windows PowerShell에서는 두 번째 줄 대신 .\\.venv\\Scripts\\Activate.ps1을 사용합니다. Python 실행 파일 이름이 python3인 경우 첫 줄의 python을 python3로 바꿉니다.

## 파일

- app.py는 Streamlit 화면입니다. 같은 폴더의 report.json을 읽습니다. 사용자가 작성한 문구는 일반 텍스트입니다.
- charim.py는 집계와 CSV 교체에 사용합니다. Python 표준 라이브러리만 필요합니다.
- report.json에는 화면 구성과 지표·필터·표·차트에 사용하는 열의 행별 값이 들어 있습니다. 차림에서 다시 열어 편집할 수 있습니다.
- .streamlit/config.toml에 로컬 접속 주소, 화면 테마와 사용 통계 설정이 들어 있습니다. 숨은 파일을 함께 보관하세요.

보고서에 담긴 값은 열람자가 확인할 수 있습니다. 표에서 CSV 버튼을 끄거나 필터로 한 항목만 보는 동작은 접근 제어 기능이 없습니다. 공유와 외부 배포 전에 개인정보, 공개 범위, 데이터 이용 권한과 서비스 인증을 확인하세요. 이 패키지는 로그인 기능이 없으며 초기 설정은 127.0.0.1에 바인딩합니다.

## 새 데이터로 다시 만들기

    python charim.py summary report.json
    python charim.py refresh report.json input.csv -o next.json
    python charim.py check next.json

summary 명령에서 필터마다 --where "열=값"을 추가할 수 있습니다. refresh는 새로운 UTF-8 CSV에서 사용 중인 열 이름을 찾아 차례대로 가져옵니다. 탭 구분이면 --delimiter tab, 세미콜론이면 --delimiter semicolon을 추가하세요. 새 CSV의 모든 행을 사용합니다. 이전에 일부 행만 골라 내보냈다면 새 입력의 범위를 다시 확인하세요. 원본은 보관하고, 새 폴더에서 검증한 파일을 report.json으로 두고 실행합니다.

숫자는 쉼표 없는 정수 최대 10자리와 소수 최대 4자리입니다. 부호를 허용하며 0을 제외한 숫자에 앞자리 0이 붙으면 텍스트로 봅니다. 빈칸은 합계·평균·최솟값·최댓값·고유값에서 제외합니다. 계산 결과는 마지막에 지정한 자릿수에서 반올림하며 정확히 절반이면 절댓값이 커집니다. 차트는 표시 개수까지만 그립니다. 정확한 결과는 수치 보기에서 확인하세요.

CSV는 헤더 포함 2 MiB, 24열, 데이터 5,000행과 60,000셀 이내입니다. 셀은 최대 1,024자입니다. 내보낸 표는 스프레드시트 수식으로 읽힐 수 있는 일부 텍스트 앞에 작은따옴표를 붙입니다. 원문은 report.json에 있습니다.
`;
export function sources(doc: Sheet): Record<string, string> {
  validate(doc, true);
  return {
    "app.py": app,
    "report.json": encode(doc),
    "charim.py": model,
    ".streamlit/config.toml": settings(doc),
    "requirements.txt": lock,
    "README.md": quickstart,
  };
}
export function application(doc: Sheet) {
  const files = sources(doc);
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([path, v]) => ["Charim-app/" + path, strToU8(v)])),
    { level: 6, mtime: new Date(2000, 0, 1) },
  );
}

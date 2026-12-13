# 차림 · 손으로 만드는 Streamlit 보고서

매주 CSV를 받아 같은 양식의 보고서를 만드는 분을 위한 도구입니다. 책방 예제에서 지점을 바꿔 보고, 새 데이터를 연결해 나만의 지표와 차트를 만드세요. 받는 사람에게는 브라우저에서 읽는 HTML 한 장을, 다음 달 담당자에게는 데이터만 교체할 수 있는 Python 프로젝트를 건넬 수 있습니다.

[차림 편집기 다운로드](https://raw.githubusercontent.com/PHJ2000/Steamlit-Test/product/ready-20261212/Charim.html) · [책방 CSV](examples/shop.csv) · [내보낸 앱 예제](app.py) · [첫 Streamlit 코드](examples/hello.py)

![차림 작업실에서 책방의 매출과 수량을 편집하는 화면](docs/studio.png)

## 첫 보고서 만들기

1. `Charim.html`을 파일로 저장하고 최신 브라우저에서 여세요. GitHub에서는 파일의 **Download raw file**을 사용하세요. 편집·보관·미리보기·내보내기에 서버나 계정이 필요 없습니다.
2. **미리보기**에서 연남 지점을 고르세요. 가상 판매량이 전체 591권에서 324권으로, 표는 42행에서 21행으로 바뀝니다. 분야에서 소설까지 고르면 7행, 132권입니다.
3. 위쪽 문서 이름에서 빈 문서, 책방, 그림 모임, 초대장, Hello 예제를 고릅니다. **데이터**에서 CSV를 열거나 스프레드시트의 셀을 붙여넣으세요. 보관할 열을 골라 자동으로 배치하거나 기존 블록과 새 열을 대응시킬 수 있습니다.
4. **편집**에서 소제목·본문·강조 문장·구분선·지표·차트·표를 조합합니다. 목록에서 끌거나 화살표로 옮기세요. 여섯 강조색과 밝은 화면·어두운 화면, 본문 너비를 고를 수 있습니다. **코드**에서 생성할 프로젝트를 확인하세요.
5. **저장**에서 먼저 작업 JSON을 받으세요. **내보내기**에서 실제 보낼 행과 열을 읽고 확인한 후 원하는 형식을 받습니다. HTML을 다시 열어 수치와 범위를 대조하세요.

Ctrl 또는 ⌘와 S로 저장, Z로 실행 취소, Shift와 Z로 다시 실행합니다. 입력란에서는 브라우저의 글자 편집 단축키가 우선합니다. Esc로 창을 닫습니다.

## 무엇을 저장하나요?

| 형식 | 내용과 사용처 |
| --- | --- |
| 작업 JSON | 선택해 가져온 **모든 열과 행** 및 화면 구성. 차림에서 이어서 편집합니다. 현재 필터 값과 되돌리기 이력은 제외합니다. |
| 기기 보관함 | 사용자가 저장한 문서 최대 12개. 같은 브라우저와 저장 영역에서 엽니다. 다른 탭이 수정한 사본을 덮어쓰지 않습니다. |
| 독립 HTML | 공유할 데이터와 필터·지표·차트·표가 한 파일에 들어갑니다. 인쇄할 때 표는 현재 페이지만 나옵니다. |
| Streamlit ZIP | `app.py`, `charim.py`, `report.json`, `requirements.txt`, `.streamlit/config.toml`, 실행 설명서. `report.json`은 차림에서 다시 열 수 있습니다. |

![내보내기 전 행과 열의 범위를 보여 주는 화면](docs/sharing.png)

**공유본에 원자료가 들어갑니다.** 필터가 적용돼 있으면 해당 행만 내보내는 선택이 기본입니다. 지표·차트·표·필터에 사용하는 열의 행별 값이 들어갑니다. 숨긴 차트 범주나 다른 표 페이지의 값까지 열람할 수 있습니다. CSV 버튼을 끄는 것으로 접근 권한이 제한되지 않습니다. 공유 전 개인정보를 제거하고 제목·본문의 범위와 데이터 사용 권한도 확인하세요. 집계치만 공유하려면 미리 집계한 CSV로 문서를 만드세요.

- 기본 작업은 탭의 메모리에만 남습니다. 새로고침·종료 전에 저장하세요. 최대 40단계의 취소 이력은 문서나 데이터를 새로 열면 초기화됩니다.
- 보관함은 IndexedDB를 사용합니다. 비공개 창, 로컬 파일 경로, 브라우저 설정, 저장 용량에 따라 사용할 수 없거나 사라질 수 있습니다. JSON도 따로 보관하세요. 기기와 파일은 평문 저장입니다.
- 독립 HTML과 편집기는 글꼴과 코드를 포함하고 외부 네트워크 연결을 막습니다. 신뢰할 수 있는 경로로 받은 파일만 여세요.

## Streamlit에서 실행하기

Python 3.12를 권장합니다. 다운로드한 ZIP을 풀고 `.streamlit` 폴더까지 포함한 프로젝트 디렉터리에서 실행하세요. 패키지 설치에는 네트워크나 미리 받은 패키지가 필요합니다.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python charim.py check report.json
python -m streamlit run app.py
```

Windows PowerShell에서는 처음 두 줄을 `py -3.12 -m venv .venv`와 `.\.venv\Scripts\Activate.ps1`로 바꿉니다. 브라우저에서 <http://127.0.0.1:8501>을 엽니다. Ctrl+C로 종료하세요. 프로젝트 루트의 [설정](.streamlit/config.toml)은 로컬 주소에만 연결하고 사용 통계를 끕니다. 로그인, 역할 구분, 서비스 운영과 관련된 인증·접속 관리는 제공하지 않습니다. 공유 서버에 올리기 전에 별도로 갖춰야 합니다.

![내보낸 Python 앱에서 기본 Streamlit 위젯과 차트로 읽는 모습](docs/app.png)

소스 저장소와 전체 배포판에서는 `python -m streamlit run steamlitapp.py`로 작업실도 열 수 있습니다. 기존 진입점 이름을 유지했습니다. [st.iframe](https://docs.streamlit.io/develop/api-reference/text/st.iframe)에는 패키지 안의 고정된 편집기만 전달합니다. 원래 세 가지 명령은 [hello.py](examples/hello.py)에 있습니다. 내보낸 앱은 같은 폴더의 JSON을 검증해 기본 위젯과 [Vega-Lite 차트](https://docs.streamlit.io/develop/api-reference/charts/st.vega_lite_chart)로 다시 그립니다. 사용자 입력은 일반 글자로 표시합니다. 두 화면에서 글꼴, 항목 배치와 축 간격은 다를 수 있습니다.

### 다음 주 데이터 교체하기

표준 라이브러리만 사용하는 CLI입니다. **내보낸 프로젝트**의 `report.json`을 입력합니다.

```sh
python charim.py check report.json
python charim.py summary report.json --where 지점=연남 --where 분야=소설
python charim.py refresh report.json examples/shop.csv -o next.json
python charim.py check next.json
```

예제 대신 실제 파일 경로를 넣으세요. 구분자는 기본 쉼표이며 `--delimiter tab`, `--delimiter semicolon`도 지원합니다. 사용하던 열을 이름으로 찾고 불필요한 열을 제외합니다. 이전에 일부 행만 내보냈어도 **새 CSV의 모든 행**이 들어갑니다. 기존 파일은 덮어쓰지 않습니다. 새 사본에서 검증한 결과를 `report.json`으로 두고 앱을 다시 실행하세요. `summary`는 문서에 정의된 필터만 받습니다.

## 데이터 기준

- UTF-8 CSV, 첫 줄에 서로 다른 열 이름, 쉼표·탭·세미콜론. 따옴표 안의 줄바꿈을 지원합니다. 최대 2 MiB, 24열, 데이터 5,000행, 60,000셀, 셀당 1,024자, 작업 JSON 4 MiB입니다.
- 한 문서에 블록 24개, 한 지표 묶음에 4개, 표 12열까지입니다. 필터는 최대 2개이며 한 줄 60자 이내의 값이 120가지 이하인 열을 사용합니다. 차트는 지정한 순서로 2~24개까지 표시합니다. 정확한 수치는 **수치 보기**에서 읽으세요.
- 부호와 소수점을 지원합니다. 정수부 최대 10자리, 소수부 최대 4자리입니다. 천 단위 구분자·통화 기호·지수 표기·앞자리 0이 붙은 식별자는 텍스트로 취급합니다.
- 행 수는 빈 값도 포함합니다. 고유값 수·합계·평균·최솟값·최댓값에서는 빈칸을 뺍니다. 소수를 정수 단위로 바꿔 집계하고 마지막에만 반올림합니다. 정확히 절반이면 0에서 먼 쪽입니다.
- 표의 CSV에는 선택한 행 전체와 해당 표의 열이 들어갑니다. 일부 값은 스프레드시트에서 수식으로 읽힐 수 있어 작은따옴표를 앞에 붙입니다. 원문은 JSON에서 확인하세요.

## 개발과 검증

소스 저장소에서 Node.js 22.13 이상과 Python 3.12 가상 환경을 사용하세요.

```sh
npm ci --ignore-scripts
python -m tools.examples --check
npm test
npx playwright install chromium firefox webkit
AXE=yes npm run browser
ENGINE=firefox npm run browser
ENGINE=webkit npm run browser
npm run native
npm run package
```

- `npm run build`로 편집기, 고지문과 예제 출력물을 갱신합니다. `npm test`는 타입 검사와 재빌드 비교, JS·Python 단위 검사, 두 집계 구현 대조를 실행합니다. `CHARIM_VARIANTS=1600 npm test`로 대조량을 늘릴 수 있습니다.
- `npm run browser`는 파일로 연 편집기와 읽기용 HTML, 저장 충돌·복구, 다운로드와 화면 너비를 확인합니다. Chrome 설치본은 `PLAYWRIGHT_CHANNEL=chrome`을 지정하세요. 인쇄 직전 [flushSync](https://react.dev/reference/react-dom/flushSync)로 차트를 인쇄 너비에 맞춥니다.
- `npm run native`는 위에서 설치한 Streamlit 환경을 사용해 앱 검사와 실제 ZIP의 로컬 서버를 실행합니다. `ENGINE`과 `WIDTHS=1376,390,320`으로 범위를 지정할 수 있습니다. 설정은 [Streamlit config.toml](https://docs.streamlit.io/develop/api-reference/configuration/config.toml)을 참고하세요.
- `npm run package`가 `dist/Charim-1.0.0.zip`을 만듭니다. 압축을 푼 `Charim` 폴더에서 `sha256sum -c SHA256SUMS.txt`로 내용을 확인합니다. 합성 예제만 포함합니다.

편집기와 독립 보고서에 포함한 외부 코드·글꼴의 고지는 [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt)에 있습니다. 이 저장소 자체의 별도 재배포 라이선스는 지정하지 않았습니다.

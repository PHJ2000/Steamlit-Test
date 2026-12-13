import { useStudio } from "./ctx";
import { Add, Outline } from "./Layout";
import { Inspector } from "./Inspector";
import { DataDialog } from "./Data";
import { Share, Files, Save, Library } from "./Files";
import { Dialog, Btn, Notice } from "./ui";

function Help() {
  const { show, close } = useStudio();
  return (
    <Dialog
      title="차림 사용 안내"
      close={close}
      actions={
        <Btn tone="primary" onClick={close}>
          편집기로
        </Btn>
      }
    >
      <h3>첫 페이지 만들기</h3>
      <ol>
        <li>
          상단의 문서 이름을 눌러 빈 문서나 예제를 고릅니다.{" "}
          <button type="button" className="link" onClick={() => show("file")}>
            문서 열기
          </button>
        </li>
        <li>
          데이터에서 CSV를 열거나 표를 붙여넣으세요. 자동으로 새 보고서를 만들거나 새 열을 현재 구성과 연결할
          수 있습니다.
        </li>
        <li>블록을 눌러 이름과 모양을 바꾸세요. 목록에서 끌거나 설정의 화살표로 순서를 바꿀 수 있습니다.</li>
        <li>미리보기에서 필터를 바꿔 보고, 내보내기에서 포함할 데이터 범위를 확인하세요.</li>
      </ol>
      <Notice>
        입력 내용은 이 탭에서 처리합니다. 기기에 저장하거나 작업 JSON을 직접 받으세요. 저장 전 닫거나
        새로고침하면 사라질 수 있습니다.
      </Notice>
      <details className="disclosure">
        <summary>CSV 형식과 집계</summary>
        <p>
          첫 줄에 서로 다른 열 이름이 필요합니다. UTF-8, 구분자는 쉼표·탭·세미콜론, 최대
          24열·5,000행·60,000셀·2 MiB입니다. 따옴표 안의 줄바꿈은 유지합니다.
        </p>
        <p>
          숫자는 정수부 10자리, 소수 4자리까지 쓰세요. 통화 기호, 단위, 천 단위 쉼표, 01과 같은 식별자는
          텍스트가 됩니다. 빈칸은 개별 열 계산에서 빼며, 행 수는 전부 셉니다.
        </p>
        <p>
          평균은 선택한 행을 기준으로 구합니다. 표시할 자릿수에서 반올림합니다. 차트는 표시 항목 수만큼
          그리며, 표와 지표에는 모든 선택 행을 사용합니다.
        </p>
      </details>
      <details className="disclosure">
        <summary>작업 파일과 공유본</summary>
        <p>
          작업 JSON은 모든 열과 화면 구성을 담습니다. 현재 필터 값과 최대 40단계의 되돌리기 이력은 제외합니다.
          새 CSV나 기존 파일을 열면 되돌리기를 비웁니다.
        </p>
        <p>
          내보내면 지정한 행과 사용한 열의 데이터를 함께 담습니다. 공유 전에 민감한 정보를 제거하세요. CSV는
          수식으로 해석될 수 있는 일부 값 앞에 작은따옴표를 붙입니다.
        </p>
        <p>
          HTML은 브라우저에서 바로 읽을 수 있습니다. 인쇄할 때 표는 현재 페이지만 나옵니다. Streamlit ZIP은
          압축을 풀고 README.md를 따라 실행하세요. Python 3.12에서 검증합니다.
        </p>
      </details>
      <details className="disclosure">
        <summary>키보드 사용</summary>
        <p>
          Ctrl 또는 ⌘와 S로 저장 메뉴, Z로 실행 취소, Shift와 Z를 함께 누르면 다시 실행합니다. 입력 칸에서는
          기본 편집 단축키를 사용합니다. Esc로 창을 닫습니다.
        </p>
      </details>
      <details className="disclosure">
        <summary>차림 1.0 · 외부 구성 요소</summary>
        <pre>{__NOTICES__}</pre>
      </details>
    </Dialog>
  );
}
export function Dialogs() {
  const { modal, close, remove } = useStudio();
  switch (modal) {
    case "outline":
      return (
        <Dialog title="문서 구성" close={close}>
          <Outline />
        </Dialog>
      );
    case "properties":
      return (
        <Dialog
          title="속성 편집"
          close={close}
          actions={
            <Btn tone="primary" id="done" onClick={close}>
              완료
            </Btn>
          }
        >
          <Inspector />
        </Dialog>
      );
    case "remove":
      return (
        <Dialog
          title="블록 삭제"
          close={close}
          actions={
            <>
              <Btn onClick={close}>취소</Btn>
              <Btn id="delete" tone="danger" icon="trash" onClick={remove}>
                삭제
              </Btn>
            </>
          }
        >
          <p>선택한 블록을 지울까요? 다른 블록과 원본 자료는 유지됩니다. 실행 취소로 되돌릴 수 있습니다.</p>
        </Dialog>
      );
    case "data":
      return <DataDialog />;
    case "file":
      return <Files />;
    case "add":
      return <Add />;
    case "save":
      return <Save />;
    case "library":
      return <Library />;
    case "share":
      return <Share />;
    case "help":
      return <Help />;
    default:
      return null;
  }
}

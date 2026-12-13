"""차림 작업실 · 기존 진입점 이름을 유지합니다."""

from pathlib import Path

import streamlit as st

ROOT = Path(__file__).resolve().parent

st.set_page_config(page_title="차림 작업실", layout="wide")
st.html("""<style>
.stMainBlockContainer {padding:3.75rem 1rem 1rem;max-width:none}
@media(max-width:680px){.stMainBlockContainer {padding:3.5rem .25rem 1rem}}
</style>""")
editor = ROOT / "Charim.html"
if not editor.is_file():
    st.error("Charim.html을 같은 디렉터리에 두세요. 소스에서는 npm run build로 생성할 수 있습니다.")
    st.stop()
# Only the packaged editor is embedded. No user-controlled HTML, paths or URLs.
st.iframe(editor, height=860, alt="차림 · Streamlit 보고서 편집기")
with st.expander("별도 창이나 오프라인에서 작업하려면"):
    st.write("같은 편집기를 파일로 열 수 있습니다. 지금 편집한 내용은 먼저 작업 JSON으로 저장하세요.")
    st.download_button(
        "편집기 받기", editor.read_bytes(), file_name="Charim.html", mime="text/html", on_click="ignore"
    )
    st.code("streamlit run app.py", language="bash")
    st.write("위 명령은 내보낸 프로젝트에서 보고서를 실행합니다.")

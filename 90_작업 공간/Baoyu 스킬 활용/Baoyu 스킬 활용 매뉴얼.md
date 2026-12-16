---
title: "Baoyu 스킬 활용 매뉴얼"
type: reference
created: "2026-12-14"
updated: "2026-12-14"
status: review
source_check: partial
sources:
  - "[[90_작업 공간/이미지 만들기/Baoyu Skills/README]]"
  - "JimLiu/baoyu-skills 로컬 사본의 마켓플레이스 목록과 개별 SKILL.md"
---

# 1 바로 쓰는 Workspace 스킬

콘셉트나 기획 문서를 시각 자료로 만들 때는 아래 스킬 이름을 요청에 포함함. 파일과 절, 전달 대상, 결과 형식을 함께 지정하면 작업 범위가 분명해짐.

| 만들 결과 | Workspace 스킬 | 요청 예시 |
|---|---|---|
| 한 장짜리 요약 그림 | [`workspace-infographic`](<../../.agents/skills/workspace-infographic/SKILL.md>) | 나만의 유람기 콘셉트 기획서의 개요를 가로 4:3 PNG 한 장으로 만들어. 전체 제목은 생략해. |
| 문단을 설명하는 삽화 | [`workspace-illustration`](<../../.agents/skills/workspace-illustration/SKILL.md>) | 박첨지 문답 화면을 설명하는 문단에 넣을 삽화 한 장을 만들어. 이름과 대사 표기는 원문을 따라줘. |
| 절차와 분기를 보여 주는 도표 | [`workspace-diagram`](<../../.agents/skills/workspace-diagram/SKILL.md>) | 유람기 세션의 시작부터 리셋까지 흐름을 Mermaid로 그려. 완주와 중도 종료를 구분해. |
| 컷별 콘티와 만화 | [`workspace-comic`](<../../.agents/skills/workspace-comic/SKILL.md>) | 지정한 장면을 A4 세로 1페이지 만화로 정리해. 컷별 동작과 말풍선 문구부터 잡아줘. |
| 편집 가능한 발표 자료 | [`workspace-presentation`](<../../.agents/skills/workspace-presentation/SKILL.md>) | 지정 문서로 팀 검토용 6장 발표 자료를 만들어. 표와 차트는 편집 가능한 PPTX로 작성해. |

- 자료 전달 시 지정 문서의 정확한 절, 대상 독자, 화면비와 기한을 필요한 만큼 명시함.
- 이미지에 들어갈 한글 문구와 빼야 할 요소가 이미 정해졌다면 요청에 함께 적음.
- 실제 적용 사례에서 입력 범위, 생성 지시문과 시안 검수 방식을 확인할 수 있음. [꼭두각시 개요 스킬 비교](<../덜미 이미지 자료/작업 중/2026-12-11 꼭두각시 개요 스킬 비교/꼭두각시 개요 스킬 비교.md>)

# 2 Baoyu 원본 스킬로 할 수 있는 일

로컬에 보관한 Baoyu 마켓플레이스 목록에 등록된 22개를 기준으로 정리함. 표에서 스킬 이름을 열면 원본의 세부 입력, 기본값과 결과물 구성을 확인할 수 있음. [Baoyu Skills README](<../이미지 만들기/Baoyu Skills/README.md>), [마켓플레이스 목록](<../이미지 만들기/Baoyu Skills/.claude-plugin/marketplace.json>)

## 2.1 문서 시각화와 발표

| 스킬 | 할 수 있는 일 | 입력 | 결과물 |
|---|---|---|---|
| [`baoyu-infographic`](<../이미지 만들기/Baoyu Skills/skills/baoyu-infographic/SKILL.md>) | 문서의 핵심을 한 장으로 요약 | 원문, 핵심 문구, 레이아웃과 화면비 | 인포그래픽 이미지 |
| [`baoyu-diagram`](<../이미지 만들기/Baoyu Skills/skills/baoyu-diagram/SKILL.md>) | 흐름, 상태 전이, 구성 요소 관계 시각화 | 설명 또는 Markdown 문서, 도표 유형 | 밝은 테마와 어두운 테마의 SVG 및 각각의 PNG |
| [`baoyu-article-illustrator`](<../이미지 만들기/Baoyu Skills/skills/baoyu-article-illustrator/SKILL.md>) | 글의 설명에 필요한 그림을 배치 | 원고, 삽화 유형, 스타일과 색상 팔레트 | 삽화 위치와 생성 계획, 문단별 이미지 |
| [`baoyu-slide-deck`](<../이미지 만들기/Baoyu Skills/skills/baoyu-slide-deck/SKILL.md>) | 문서를 슬라이드로 구성 | 원문, 청중, 슬라이드 수와 스타일 | 슬라이드 개요와 개별 이미지, 이미지 기반 PPTX와 PDF |

## 2.2 콘텐츠 이미지와 만화

| 스킬 | 할 수 있는 일 | 입력 | 결과물 |
|---|---|---|---|
| [`baoyu-cover-image`](<../이미지 만들기/Baoyu Skills/skills/baoyu-cover-image/SKILL.md>) | 표지나 썸네일 제작 | 제목 또는 원고, 화면비와 글자 포함 여부 | 표지 이미지 |
| [`baoyu-xhs-images`](<../이미지 만들기/Baoyu Skills/skills/baoyu-xhs-images/SKILL.md>) | 짧은 카드뉴스 시리즈 제작 | 주제 또는 원고, 카드 스타일과 레이아웃 | 샤오홍슈용 카드 이미지 묶음 |
| [`baoyu-comic`](<../이미지 만들기/Baoyu Skills/skills/baoyu-comic/SKILL.md>) | 이야기와 설명을 지식 만화로 제작 | 원문이나 이야기, 캐릭터 참조, 화풍과 분위기 | 컷별 콘티와 만화 이미지 |

## 2.3 이미지 생성

| 스킬 | 할 수 있는 일 | 입력 | 결과물 |
|---|---|---|---|
| [`baoyu-image-gen`](<../이미지 만들기/Baoyu Skills/skills/baoyu-image-gen/SKILL.md>) | 이미지 생성과 참조 이미지 기반 변형 | 프롬프트, 참조 이미지, 화면비, 저장 위치 | 개별 이미지 또는 프롬프트 목록의 일괄 생성 결과 |
| [`baoyu-danger-gemini-web`](<../이미지 만들기/Baoyu Skills/skills/baoyu-danger-gemini-web/SKILL.md>) | Gemini 웹 기반 텍스트와 이미지 생성 | 프롬프트와 필요 시 참조 이미지 | 텍스트 응답 또는 생성 이미지. 원본이 설명하는 비공식 웹 연동 |

## 2.4 문서와 이미지 가공

| 스킬 | 할 수 있는 일 | 입력 | 결과물 |
|---|---|---|---|
| [`baoyu-format-markdown`](<../이미지 만들기/Baoyu Skills/skills/baoyu-format-markdown/SKILL.md>) | 원고의 구조와 표기 정리 | 일반 텍스트 또는 Markdown | 제목, 요약, 목록 등을 정리한 Markdown |
| [`baoyu-markdown-to-html`](<../이미지 만들기/Baoyu Skills/skills/baoyu-markdown-to-html/SKILL.md>) | 테마가 적용된 HTML로 변환 | Markdown, 테마, 인용 변환 여부 | HTML 문서와 필요한 렌더링 결과 |
| [`baoyu-translate`](<../이미지 만들기/Baoyu Skills/skills/baoyu-translate/SKILL.md>) | 문서 번역과 감수 | 원문, 출력 언어, 독자, 용어집 | 번역문. 빠른 번역, 일반 번역, 정밀 검토 모드 지원 |
| [`baoyu-compress-image`](<../이미지 만들기/Baoyu Skills/skills/baoyu-compress-image/SKILL.md>) | 이미지 용량 축소와 포맷 변환 | 이미지 파일 또는 폴더, 품질 옵션 | WebP 기본 출력 또는 PNG |

## 2.5 자료 수집과 요약

| 스킬 | 할 수 있는 일 | 입력 | 결과물 |
|---|---|---|---|
| [`baoyu-url-to-markdown`](<../이미지 만들기/Baoyu Skills/skills/baoyu-url-to-markdown/SKILL.md>) | 웹페이지를 읽기 쉬운 자료로 저장 | 열람 가능한 페이지 URL | 본문 중심의 Markdown |
| [`baoyu-youtube-transcript`](<../이미지 만들기/Baoyu Skills/skills/baoyu-youtube-transcript/SKILL.md>) | 유튜브 영상의 자막 수집 | 영상 URL, 언어 우선순위, 출력 형식 | 자막 Markdown 또는 SRT 자막 파일. 영상에 따라 자막 제공 범위가 다름 |
| [`baoyu-danger-x-to-markdown`](<../이미지 만들기/Baoyu Skills/skills/baoyu-danger-x-to-markdown/SKILL.md>) | X 게시물과 아티클을 보관 | 게시물 또는 아티클 URL | Markdown 또는 JSON. 원본이 설명하는 비공식 연동 |
| [`baoyu-podcast-summary`](<../이미지 만들기/Baoyu Skills/skills/baoyu-podcast-summary/SKILL.md>) | 인터뷰와 팟캐스트에서 핵심 논점 정리 | 녹취 텍스트, 녹취 파일 또는 유튜브 URL | 화자와 논점을 짚은 요약문 |
| [`baoyu-wechat-summary`](<../이미지 만들기/Baoyu Skills/skills/baoyu-wechat-summary/SKILL.md>) | 위챗 단체 대화 요약 | 접근 권한이 있는 단체 대화와 조회 기간, `wx-cli` | 기간별 주요 논의와 대화 요약 |

## 2.6 게시물 발행

| 스킬 | 할 수 있는 일 | 입력 | 결과물 |
|---|---|---|---|
| [`baoyu-post-to-x`](<../이미지 만들기/Baoyu Skills/skills/baoyu-post-to-x/SKILL.md>) | X 게시물과 장문 아티클 준비 및 발행 | 텍스트, 이미지, 영상 또는 아티클 원고 | 게시물 또는 X 아티클 |
| [`baoyu-post-to-wechat`](<../이미지 만들기/Baoyu Skills/skills/baoyu-post-to-wechat/SKILL.md>) | 위챗 공식 계정의 글과 이미지형 게시물 작성 | 원고 또는 HTML, 이미지, 계정 설정 | 위챗 형식의 게시물 초안 또는 발행 결과 |
| [`baoyu-post-to-weibo`](<../이미지 만들기/Baoyu Skills/skills/baoyu-post-to-weibo/SKILL.md>) | 웨이보 일반 게시물과 헤드라인 아티클 발행 | 텍스트와 미디어, 또는 Markdown 아티클 | 웨이보 게시물 또는 장문 아티클 |

게시 대상 계정과 글, 첨부 파일을 확정한 뒤 실제 발행을 요청함. 원고 준비 단계에서는 초안까지만 요청할 수 있음.

## 2.7 앱 패키지 구성 확인

| 스킬 | 할 수 있는 일 | 입력 | 결과물 |
|---|---|---|---|
| [`baoyu-electron-extract`](<../이미지 만들기/Baoyu Skills/skills/baoyu-electron-extract/SKILL.md>) | 분석 권한이 있는 Electron 앱 패키지의 구성 확인 | 앱 이름, 설치 경로 또는 ASAR 파일 | 리소스와 JavaScript. 소스 맵이 있으면 원본 코드 구조 복원 |

# 3 원본 스킬 호출 예시

아래 슬래시 명령은 Baoyu 스킬을 등록한 에이전트의 입력 예시임. `source.md`와 `transcript.md`는 사용할 자료 경로로 바꿈.

## 3.1 기획 설명 자료 만들기

```text
/baoyu-infographic source.md --aspect 4:3
/baoyu-diagram source.md --type sequence --out flow.svg
/baoyu-slide-deck source.md --audience executives --slides 6 --outline-only
```

- 한 장 요약은 보여 줄 문구와 배치 순서부터 정함.
- 시스템 흐름은 시작과 종료, 조건이 갈리는 지점, 예외 후 복귀 위치를 원문에서 추출해 전달함.
- 발표 개요를 먼저 확인하고 각 장의 핵심 문장과 근거를 정한 뒤 슬라이드 이미지를 제작함. [인포그래픽 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-infographic/SKILL.md>), [다이어그램 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-diagram/SKILL.md>), [발표 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-slide-deck/SKILL.md>)

## 3.2 표지와 본문 삽화 만들기

```text
/baoyu-cover-image source.md --aspect 16:9 --no-title
/baoyu-article-illustrator source.md --type flowchart --style notion
/baoyu-comic source.md --layout cinematic --aspect 16:9
```

- 표지에는 사용 위치와 글자 포함 여부를 지정함.
- 삽화에는 연결할 문단과 그림으로 설명할 내용을 지정함.
- 만화에는 페이지 규격, 컷 수, 유지할 캐릭터 특징과 정확한 대사를 지정함. [표지 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-cover-image/SKILL.md>), [삽화 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-article-illustrator/SKILL.md>), [만화 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-comic/SKILL.md>)

## 3.3 웹 자료를 받아 문서로 정리하기

```text
/baoyu-url-to-markdown https://example.com/article -o source.md
/baoyu-podcast-summary transcript.md
/translate source.md --to ko --mode refined --glossary terms.md
/baoyu-markdown-to-html source.md --cite
```

- 웹 본문을 저장해 번역이나 HTML 변환에 재사용할 수 있음.
- 인터뷰 요약을 요청할 때 우선 볼 주제, 결과 언어와 독자를 적으면 검토 범위가 분명해짐.
- 번역 용어가 정해져 있다면 원문과 함께 용어집을 지정함. [웹페이지 변환 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-url-to-markdown/SKILL.md>), [팟캐스트 요약 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-podcast-summary/SKILL.md>), [번역 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-translate/SKILL.md>), [HTML 변환 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-markdown-to-html/SKILL.md>)

# 4 등록과 실행 조건

- Workspace의 `workspace-` 스킬 5개는 프로젝트의 `.agents/skills`에 배치되어 있음. 1절의 이름으로 요청함.
- Baoyu 원본의 `baoyu-` 스킬을 직접 쓰려면 사용할 에이전트에 해당 스킬을 등록함. 원본 README는 Node.js와 Bun 실행 환경, 설치 명령과 Codex의 프로젝트 단위 등록 방식을 안내함. [Baoyu Skills README](<../이미지 만들기/Baoyu Skills/README.md>)
- 이미지 생성은 선택한 생성 도구와 제공자 설정에 따라 실행됨. 웹페이지 수집과 게시에는 해당 스킬이 사용하는 브라우저 또는 계정 구성이 필요할 수 있음. [이미지 생성 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-image-gen/SKILL.md>), [웹페이지 변환 원본](<../이미지 만들기/Baoyu Skills/skills/baoyu-url-to-markdown/SKILL.md>)
- UI 목업이나 인터랙티브 HTML 시제품이 필요하면 README에서 소개하는 별도 프로젝트 `baoyu-design`을 확인함. [Baoyu Design](https://github.com/JimLiu/baoyu-design)

# 5 확인 범위

- 로컬 원본의 README와 스킬 정의를 바탕으로 기능과 호출 예시를 정리함. 원본 스킬의 실행 및 서비스별 접근 상태는 미확인.
- Workspace의 다섯 스킬은 프로젝트에 배치된 정의와 연결함. 실행 결과는 작업별 검수 기록에서 확인함.

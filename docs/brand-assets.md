# 브랜드 자산과 글꼴

## 원본

- `public/assets/brand/geumjeongsan-mark.webp`는 사용자가 제공한 金井山 산수화와 붓글씨 원본이다.
- `public/assets/brand/welcome-package.webp`는 사용자가 제공한 노란 WELCOME PACKAGE 그림이다.
- 헤더의 산 문양과 金井山 글자는 같은 원본 이미지의 표시 영역만 CSS로 분리했다. 원본 비트맵, 붓글씨, 산 그림을 다시 그리거나 변형하지 않는다.
- `src/Brand.tsx`의 공통 로고를 랜딩·웹앱 헤더·웹앱 하단에서 사용한다. 로그인 화면도 같은 원본 산 문양을 사용한다.
- 작은 탭 아이콘은 동일 원본 이미지로 연결한다. 전용 벡터 원본이 확보되면 식별성을 추가로 검수한다.

## 발표자료의 글꼴

`PPT/자연에서_김성훈.pptx`의 1장 XML은 Hahmlet·Noto Sans KR, 5장은 Noto Sans CJK KR을 지정한다. 웹앱과 랜딩에 Hahmlet 제목 및 Noto Sans KR 본문을 공통 적용하고, 번체중문에는 Noto Sans TC를 적용한다.

`src/fonts.css`의 웹폰트는 Google Fonts 공식 배포 파일을 사용한다. 필요한 고정 UI 글자와 라틴 확장 글자를 포함하는 부분 파일로, 앱 서버에서 제공하므로 방문 시 Google에 글꼴 요청을 보내지 않는다. 사용자 게시글·닉네임의 부분 파일 미포함 글자는 시스템 글꼴로 보완한다. 글꼴 라이선스는 `public/assets/fonts/*-OFL.txt`에 보관한다.

UI 번역과 문구를 변경한 뒤 다음 명령으로 글자 범위를 갱신할 수 있다.

```sh
node scripts/refresh-brand-fonts.mjs
```

이 스크립트는 `src`의 TS·TSX 코드만 읽으며 사용자 데이터·로그·환경변수를 읽거나 전송하지 않는다. 필요한 고유 글자 목록만 Google Fonts에 요청한다. 원래 랜딩 부분 파일은 기존 기록과의 호환성을 위해 보존하되 새 공통 CSS에서는 사용하지 않는다.

공식 API 문서 https://developers.google.com/fonts/docs/css2

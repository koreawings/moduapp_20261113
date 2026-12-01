# Vercel 배포

## 프로젝트 설정

GitHub의 `koreawings/moduapp_20261113`, Production Branch `main`, Root Directory는 저장소 루트를 선택한다. `vercel.json`은 Vite 빌드와 `dist` 출력, API 라우팅, CA 인증서 포함을 정의한다. Node.js는 `package.json`의 24.x를 사용한다. 설치 명령은 pnpm 11.25.0과 frozen lockfile을 명시한다.

`api/index.js`가 `/api` 요청을 기존 Node 핸들러로 전달한다. 함수는 별도 리스닝 소켓을 만들지 않는다. 정적 화면은 Vercel에서 제공하고 API 실패나 알 수 없는 API 경로를 SPA HTML로 바꾸지 않는다.

CLI로 배포할 때는 버전 관리된 소스에서 빌드한다. 배포마다 업로드 파일 목록에서 로컬 DB, 환경파일, 검증 로그와 작업 자료가 없는지 확인한다. 11월 17일 배포에는 문서와 테스트 소스가 포함됐으며 해당 경로는 공개 웹 요청에서 404를 반환했다.

## 환경변수

| 이름 | 값 | 범위 |
| --- | --- | --- |
| `DATABASE_URL` | 운영 Supabase 전용 역할의 Transaction pooler 연결 문자열, 포트 6543 | 서버 전용, Production |
| `PREVIEW_DATABASE_URL` | 운영과 분리된 시험 PostgreSQL 연결 문자열 | 서버 전용, Preview |
| `DATABASE_SSL_CA` | `certs/supabase-ca.crt` | 서버 전용. Production과 Preview에 각각 설정 |
| `APP_ORIGIN` | 추가 운영 도메인이 있을 때만 `https://실제도메인` | 선택, Production |

환경변수 변경 후 해당 환경을 다시 배포한다. Preview에는 승인된 검수자만 접속하도록 Vercel Deployment Protection을 켜고, 검수 권한이 없는 브라우저에서 화면과 API 접근이 차단되는지 확인한다. [Vercel 배포 보호](https://vercel.com/docs/deployment-protection) · [Supabase 환경 분리](https://supabase.com/docs/guides/deployment/managing-environments)

Supabase 연결 문자열 형식은 `postgresql://kj_trail_backend.PROJECT_REF:URL_ENCODED_PASSWORD@POOLER_HOST:6543/postgres`다. `NEXT_PUBLIC_`나 `VITE_` 접두사를 붙이지 않는다. Supabase URL/publishable key만으로 서버 DB 저장이 연결되지는 않는다. 기존 스키마는 다시 실행하지 않는다.

Vercel의 System Environment Variables 자동 노출을 켠다. 서버는 `VERCEL_URL`과 환경별 도메인을 사용한다. Production에서는 `VERCEL_PROJECT_PRODUCTION_URL`과 선택한 `APP_ORIGIN`을, Preview에서는 `VERCEL_BRANCH_URL`을 허용한다. 임의의 `*.vercel.app` 전체를 허용하지 않으며 Preview가 운영 도메인을 자동으로 신뢰하지 않는다. 외부 프록시의 Host/Proto 값으로 이 허용 목록을 넓히지 않는다.

`NODEJS_HELPERS=0`은 `vercel.json`에 빌드 및 런타임용으로 포함된 공개 설정이다. 기존 API가 원본 요청 본문을 32KiB까지 직접 읽고 검증할 수 있도록 Vercel의 본문 사전 버퍼링을 끈다. 사용자 비밀번호나 DB 연결 값은 해당 설정 파일에 포함하지 않는다.

## 저장과 세션

Vercel에서는 해당 환경의 DB 연결값이 없거나 초기 연결에 실패하면 API가 JSON 503을 반환한다. Preview는 `PREVIEW_DATABASE_URL`만 사용한다. Preview의 연결 대상이 별도 시험 DB인지 등록할 때 확인한다. 실패한 초기 풀을 닫고 다음 요청에서 초기화를 다시 시도한다. 정상 초기화 후에는 같은 함수 인스턴스에서 앱과 풀을 재사용한다.

풀은 인스턴스당 최대 3개 연결이며 `attachDatabasePool`로 유휴 연결 정리를 연결한다. Supabase 트랜잭션 풀러를 사용하고 서버 인증·권한 검사·감사 기록의 기존 트랜잭션을 유지한다. 로그인 쿠키는 `Secure; HttpOnly; SameSite=Strict`다.

기존 요청 제한은 함수 인스턴스 메모리에 있으므로 전체 배포에 걸친 전역 요청 한도를 보장하지 않는다. 실제 공개 운영의 트래픽 제한·운영 정책·백업 검증은 별도로 확인한다.

## 적용 순서와 복구

새 앱은 PostgreSQL 스키마 v2·v3·v4에서 시작할 수 있다. 배포 직후 `/api/health`의 `ok: true`, `mode: "hosted"`, `storage: "postgresql"`과 다음 기능 상태를 확인한다.

| DB 버전 | `capabilities.communitySpaces` | `capabilities.profileAvatars` |
| --- | --- | --- |
| v2 | `false` | `false` |
| v3 | `true` | `false` |
| v4 | `true` | `true` |

1. **분리된 시험 DB에서 먼저 리허설한다.** v2에서 새 앱과 기존 데이터의 호환성을 확인한다. [003_community_spaces.sql](../db/migrations/003_community_spaces.sql)로 v3, [004_user_profiles.sql](../db/migrations/004_user_profiles.sql)로 v4를 순서대로 적용한다. 적용한 파일은 이력으로 확인하고 한 번씩만 실행한다. 스키마 변경 뒤에는 다시 배포해 새 함수 인스턴스가 최신 버전을 읽도록 한다. 시험 DB의 백업을 별도 환경에서 복원할 수 있는지 확인한다. [백업·복구 안내](operations.md)
2. **보호된 Preview에서 v4를 검수한다.** Vercel 빌드 성공과 상태 응답을 확인한다. `/landing/`, 코스 상세 공유 링크, 세 언어 전환을 확인한다. 가상 계정과 시험 데이터로 회원가입·재로그인, 게시글·채팅 저장, 권한별 공간 접근, 프로필 이미지 표시를 시험한다. `/api/translation/status`는 `available: false`여야 한다. Google 연동은 보류 상태이며 실제 번역을 호출하지 않는다. [번역 운영 기록](translation.md)
3. **운영 DB v2에 호환 앱을 먼저 배포한다.** 배포 전에 현재 운영 배포 ID와 DB 버전을 확인한다. 배포 후 `/api/health`, `/api/courses`, 랜딩과 코스 화면은 읽기 요청으로만 점검한다. 가입, 게시글, 메시지, 프로필 변경은 시험 DB에 연결한 Preview에서 검수한다. 현장 답사 전 코스는 공식 참고와 확인 중 상태로 표시한다. 정상 확인 후 호환 배포 ID를 복구 기준으로 기록한다.
4. **운영 DB 변경 확인을 받은 뒤 v3·v4를 적용한다.** 운영 백업과 복원 방법을 확인하고 같은 순서로 적용한 뒤 새 함수 인스턴스에서 상태를 다시 확인한다. v2 전용 기존 배포는 DB가 v3·v4로 올라가면 시작 오류가 난다. DB 변경 뒤 앱 복구가 필요하면 해당 DB 버전을 지원하는 걸 확인한 배포본으로 복귀한다. DB 복구는 복구 시점 이후 기록에 영향을 주므로 별도 복원 절차로 처리한다. [Vercel 배포 복귀](https://vercel.com/docs/instant-rollback)

503이면 해당 환경의 DB 연결값·비밀번호·CA 경로와 Vercel 시스템 변수를 확인한다. `invalid_host`이면 현재 주소가 운영/배포/브랜치 도메인 또는 `APP_ORIGIN`에 포함되는지 확인한다. `origin_rejected`이면 요청을 현재 배포의 HTTPS 화면에서 다시 보낸다. 로그에 실제 연결 문자열이나 요청 비밀번호를 남기지 않는다.

## 기존 배포 기준 검증 기록 (2026-11-13)

`npm run verify`에서 타입 검사, 일반·호스팅 테스트 43개, PostgreSQL 테스트 7개와 Vite 빌드가 통과했다. 실제 `@vercel/node` 실행기에서 `/api/health`의 hosted/PostgreSQL 응답과 `/api/courses` 조회를 확인했고, 잘못된 JSON은 400, 크기 초과 요청은 413으로 거부됐다. 원격 DB 확인에는 읽기 요청만 사용했다.

Vercel 설정 스키마·라우팅 컴파일과 함수 파일 추적도 확인했다. 번들에는 CA와 서버 의존성이 포함된다. 이 절의 수치는 11월 13일 기준판의 검증 결과다. 새 배포 결과는 배포 ID, 확인 시각, DB 버전과 함께 기록한다.

## 클라우드 검수 기록 (2026-11-17)

- 소스는 검수 커밋 `fe30f22`다. 별도 서울 리전 시험 DB에 v2·v3·v4를 적용했다. 전용 서버 역할로 인증서를 검증하며 접속했고, 18개 테이블의 행 단위 보호와 브라우저 역할의 읽기 권한 0개를 확인했다.
- 16시 54분경 생성한 로그인 보호 Preview에서 PostgreSQL 연결, 랜딩·앱 경로, 가상 계정 두 개의 가입·로그인, 게시글과 프로필 저장, 개인 게시판과 초대 채팅 권한을 검수했다. 번역은 비활성이었다. 시험 DB 검수 뒤 무료 프로젝트 자리를 돌려주기 위해 시험 DB를 중지했다. 시험 DB 재개 전에는 해당 Preview의 회원·커뮤니티 API를 사용할 수 없다. [시험 배포](https://vercel.com/koreawings/moduapp-20261113/UzJ1jHVZxQPsYDepYN9X2KzjUS7w)
- 16시 57분경 생성한 공개 주소 미연결 운영 후보에서 운영 PostgreSQL v2 읽기 요청이 정상 응답했다. 게시판·채팅방 생성과 프로필 편집 상태는 모두 꺼져 있었다. 공개 주소에서는 기존 배포 `dpl_AWU2Wx5wMxoDV6SgrjR2qbL8oSfk`가 정상 응답했다. [운영 후보](https://vercel.com/koreawings/moduapp-20261113/4UFfuLRQzwgb7ydgrsLTsgp8NuGx)
- 검수 중 Vercel CLI가 자동으로 만든 자동화 접근 키를 폐기하고 로그인 보호 설정을 확인했다.
- 시험 DB 중지 뒤 `todolist_app_20261113`을 다시 켰고, Supabase의 정상 상태와 읽기 요청 성공을 확인했다.
- 검수 후보 `dpl_4UFfuLRQzwgb7ydgrsLTsgp8NuGx`를 공개 주소에 연결했다. 운영 v2 DB 연결과 게시판·채팅 목록 읽기, 랜딩에서 범어사 코스 저장·일정 연결을 확인했다. 게시판·채팅방 생성과 프로필 이미지 기능은 DB v3·v4가 필요하다.
- 운영 Supabase 조직은 Free 요금제다. 수동 백업 파일과 별도 환경 복원 실습 결과는 확인되지 않았다. 운영 DB 변경 전에 관리자 권한의 `pg_dump`로 백업하고 별도 DB에 `pg_restore`하여 데이터와 접근 권한을 확인한다. 새 DB 도입 또는 운영 DB 업데이트 전에는 사용자에게 확인한다. [Supabase Free 백업 안내](https://supabase.com/kb/faqs/platform/free-plan-backups)
- 공개 배포는 CLI로 연결했으며 GitHub의 `main`은 이전 `ba4b0b16`이다. 저장소가 공개 상태이므로 코드와 이미지 공개 범위를 확인해 동기화하기 전에는 GitHub 자동 배포가 이전 코드를 다시 올릴 수 있다.

## 참고

- [Vercel Node.js 함수](https://vercel.com/docs/functions/runtimes/node-js)
- [Vercel 환경변수](https://vercel.com/docs/environment-variables)
- [Vercel DB 풀 관리](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package#attachdatabasepool)
- [Supabase DB 연결과 풀러](https://supabase.com/docs/guides/database/connecting-to-postgres)

# 🎮 같겜 (gatgame)

**친구랑 같이 할 게임, 이미 다 갖고 있을지도?**

> 이름의 **같겜**은 "같이 할 게임"과 "같은 게임"을 함께 뜻합니다. 영문 표기 **gatgame**은 "같겜"을 소리 나는 대로 옮긴 것입니다 (gat = 같이, game = 게임).

Steam · Xbox · PlayStation · Epic · Nintendo에 흩어진 게임 라이브러리를 한곳에 모으고, **초대코드로 만든 친구 그룹**끼리 서로 무엇을 갖고 있는지 공유하는 웹 서비스입니다.

> "이 게임 같이 할 사람 누구 있지?" — 친구마다 쓰는 플랫폼이 달라서 매번 물어봐야 했던 문제를 풀기 위해 만들었습니다.

Next.js 단일 앱 + SQLite 구성이고, 시놀로지 NAS에 Docker로 직접 호스팅해서 운영하고 있습니다.

## 주요 기능

| 기능 | 설명 |
|---|---|
| **내 서재** | 모든 플랫폼의 게임을 하나의 목록으로. 여러 플랫폼에 있는 같은 게임은 하나로 묶고 플랫폼 뱃지로 표시. 검색·플랫폼 필터·플레이 시간순/최근 플레이순 정렬 |
| **누가 갖고 있지?** | 게임 이름으로 검색하면 같은 그룹 친구 중 누가 어떤 플랫폼에서 갖고 있는지 표시. 검색하지 않으면 그룹 사람들의 게임을 모두 합친 **그룹 서재**를 보여줌 (그룹·플랫폼 필터, 많이 가진 순 정렬) |
| **그룹** | 초대코드로 그룹을 만들고 참여. 한 사람이 여러 그룹(예: 대학 동기, 회사 동료)에 속할 수 있고, **같은 그룹 사람끼리만** 라이브러리가 보임 |
| **그룹 관리** | 그룹 이름 변경, 그룹마다 Discord 서버 초대 링크 등록, 멤버 내보내기. 그룹을 만든 사람이 그룹원을 **관리자**로 정할 수 있고, 내보낸 사람은 같은 코드로 다시 들어올 수 없음 |
| **프로필** | 프로필 사진(직접 올리거나 이모지 선택, 움직이는 GIF 가능), 한 줄 소개, 자주 하는 게임, 친구 추가 정보(Steam 친구 코드, Xbox 게이머태그, PSN ID, 닌텐도 친구 코드, Discord). 친구 추가 정보는 라이브러리를 비공개로 해도 그룹원에게 공유됨 |
| **여러 계정 연결** | Steam 계정을 여러 개(본계정 + 부계정) 연결하면 게임을 합쳐서 조회. 같은 게임의 플레이 시간은 합산 |
| **의견 보내기** | 개선 제안이나 오류를 개발자에게 전달. 사이트 관리자가 관리자 페이지에서 확인하고, 보낸 사람은 확인 여부를 볼 수 있음 |
| **Game Pass 카탈로그** | 한국 스토어 기준 현재 Game Pass 게임 목록(PC/콘솔)과, 그룹 친구 중 누가 해봤는지 표시 |

## 기술 스택

- **Frontend / Backend**: Next.js 16 (App Router, Route Handlers), React 19, TypeScript, Tailwind CSS 4
- **DB**: SQLite (Node.js 내장 `node:sqlite`, WAL 모드). 네이티브 모듈 빌드가 필요 없어서 x86/ARM NAS 모두에서 동작
- **배포**: GitHub Actions → GHCR 멀티 아키텍처 이미지(amd64/arm64), Docker 멀티스테이지 빌드 + Next.js `standalone` 출력, 시놀로지 NAS + 역방향 프록시(HTTPS, Let's Encrypt) + DuckDNS

## 설계 포인트

**그룹 단위 접근 제어**
"볼 수 있는 사람" 조건(본인이거나, 라이브러리를 공개했고 나와 같은 그룹에 속한 사람)을 SQL 조각 하나로 만들어 검색·친구 목록·Game Pass 보유자 조회에 똑같이 적용했습니다. 다른 그룹 사람의 페이지에 직접 접근하면 403이 아니라 404를 돌려줘서, 그 사람이 있는지조차 알 수 없게 했습니다.

**운영 중인 DB의 무중단 스키마 변경**
"플랫폼당 계정 1개" 구조를 "계정 여러 개" 구조로 바꾸면서 기본키가 달라졌습니다. SQLite는 기본키를 `ALTER`로 바꿀 수 없어서, 앱이 처음 DB를 열 때 구버전 구조를 감지해 트랜잭션 안에서 테이블을 다시 만들고 데이터를 옮기도록 했습니다. 그룹 기능을 도입할 때도 기존 회원을 '기본 그룹'으로 묶고, 친구들에게 이미 나눠준 초대코드를 그 그룹의 코드로 이어 쓰게 해서 사용자가 따로 할 일이 없도록 했습니다.

**민감정보 보호**
플랫폼 토큰과 API 키는 AES-256-GCM으로 암호화해서 저장합니다. 비밀번호는 해시로 저장하고, 세션 토큰도 해시만 DB에 둡니다. 비밀번호를 잊으면 미리 인증해 둔 이메일로 6자리 번호를 받아 새로 정합니다. 번호는 5분 동안 5번까지만 시도할 수 있고, 등록된 이메일인지는 화면에 알려주지 않습니다. 로그인 시도 횟수 제한과 전체 가입자 수 상한(`MAX_USERS`)을 두었습니다. 프로필 사진은 파일 이름이나 Content-Type이 아니라 파일 앞부분(매직 바이트)으로 실제 이미지인지 검사하고, Discord 초대 링크는 `discord.gg` 형식만 받아 다른 사이트로 유도하는 링크를 막습니다.

가입 악용을 막기 위해 한 IP에서 하루 10명까지만 가입할 수 있고, 초대코드를 10번 틀리면 15분 동안 막습니다(가입할 때는 IP별, 그룹에 참여할 때는 계정별). IP는 서버 메모리에만 두고 DB에 저장하지 않습니다. 역방향 프록시가 `X-Forwarded-For`를 보내야 하며, 접속 IP가 사설 IP로 보이면 IP별 제한은 걸리지 않습니다.

**그룹 권한 모델**
만든 사람 → 관리자 → 일반 그룹원의 3단계입니다. 관리자는 그룹 이름·Discord 링크를 바꾸고 일반 그룹원만 내보낼 수 있으며, 만든 사람이나 다른 관리자는 내보낼 수 없게 해서 관리자끼리 서로 내보내는 상황을 막았습니다. 관리자 지정과 차단 해제는 만든 사람만 할 수 있습니다. 예전의 개별 권한(Discord 링크 변경 / 멤버 내보내기)을 받았던 사람은 DB 이관 때 관리자로 옮겨집니다.

**제목 정규화로 플랫폼 간 매칭**
같은 게임도 플랫폼마다 이름이 조금씩 다릅니다(`™`, `for Windows 10`, `(PS4 & PS5)`, `Standard Edition` 등). 이런 표기를 정규화한 키로 같은 게임을 묶습니다.

## 플랫폼별 연동 방식

| 플랫폼 | 방식 | 불러오는 내용 | 비고 |
|---|---|---|---|
| Steam | 공식 Web API (`GetOwnedGames`) | 보유 게임, 플레이 시간 | 관리자가 `STEAM_API_KEY` 설정. 각자 프로필·게임 세부정보를 공개로 |
| Xbox | [OpenXBL](https://xbl.io) API 키 | 플레이 기록이 있는 게임 (Game Pass 포함) | 각자 키 발급. 무료 플랜은 시간당 호출 제한 있음 |
| Game Pass | Microsoft 공개 카탈로그 | 현재 카탈로그 전체 | 로그인 불필요, 12시간마다 자동 갱신 |
| Epic | 오픈소스 런처 [Legendary](https://github.com/derrod/legendary)와 같은 인증코드 방식 | 보유 게임, 플레이 시간 | **비공식** |
| PlayStation | NPSSO 토큰 + [`psn-api`](https://github.com/achievements-app/psn-api) | 플레이 기록이 있는 게임 (PS4/PS5) | **비공식**. 약 2개월마다 다시 연결 |
| Nintendo | 직접 입력 | — | 공개 API 없음. 여러 줄 한꺼번에 붙여넣기 가능 |

> ⚠️ Epic과 PlayStation은 공식 API가 없어서 비공식 방식을 씁니다. 플랫폼 정책에 따라 예고 없이 동작하지 않을 수 있습니다. 이 프로젝트는 초대받은 소규모 그룹이 각자 자기 계정을 연결해서 쓰는 개인 프로젝트이고, 각 플랫폼과는 관계가 없습니다.

## 로컬 개발

```bash
cp .env.example .env    # 값 채우기
npm install
npm run dev             # http://localhost:3000
```

Node.js 22.13 이상이 필요합니다 (내장 `node:sqlite` 사용).

| 환경변수 | 설명 |
|---|---|
| `APP_SECRET` | 토큰 암호화 키 (16자 이상 랜덤 문자열). **한 번 정하면 바꾸지 마세요** — 바꾸면 저장된 토큰을 풀 수 없어 모든 계정을 다시 연결해야 합니다 |
| `STEAM_API_KEY` | [Steam Web API 키](https://steamcommunity.com/dev/apikey) |
| `SMTP_USER`, `SMTP_PASS` | (선택) 비밀번호 찾기 메일을 보낼 계정. Gmail 은 2단계 인증을 켜고 만든 **앱 비밀번호**를 씁니다. 없으면 이메일 등록과 비밀번호 찾기가 꺼집니다 |
| `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM` | (선택) Gmail 이 아닐 때. 기본 `smtp.gmail.com`, `465`, `SMTP_USER` 주소 |
| `MAX_USERS` | 전체 가입자 수 상한 (기본 100) |
| `INVITE_CODE` | (선택) 그룹 기능 이전부터 쓰던 초대코드. 처음 실행할 때 기존 회원 전원을 '기본 그룹'으로 묶고, 이 값을 그 그룹의 코드로 씁니다 |
| `COOKIE_SECURE` | (선택) HTTPS 역방향 프록시 뒤에서 `true`. 보통은 자동 감지 |

**가입 흐름**: 첫 가입자는 관리자가 되며 초대코드 없이 가입합니다. 그다음 **그룹** 메뉴에서 그룹을 만들고 초대코드를 나눠주면, 친구들이 그 코드로 가입하면서 그룹에 들어옵니다.

## 배포 (CI/CD)

```
로컬에서 main 에 push
  → GitHub Actions 가 Docker 이미지 빌드 (amd64 + arm64)
  → GHCR(ghcr.io/haruipsak/game_search) 에 업로드
  → NAS 의 Container Manager 가 새 이미지를 받아 컨테이너 교체
```

NAS에서는 빌드하지 않고 완성된 이미지만 받기 때문에, NAS에 소스 코드나 git이 필요 없습니다. 워크플로는 [.github/workflows/docker-image.yml](.github/workflows/docker-image.yml)에 있습니다.

### 시놀로지 NAS 설정

1. **폴더 준비**: 공유폴더(예: `/volume1/docker/game-search`)에 아래 두 파일만 둡니다. DB는 같은 폴더의 `data/`에 생깁니다.
   - `docker-compose.yml` (이 저장소의 파일)
   - `.env` (`.env.example`을 복사해서 위 표의 값을 채움)
2. **GHCR 로그인** (저장소가 비공개인 경우): GitHub **Settings → Developer settings → Personal access tokens**에서 `read:packages` 권한만 있는 토큰을 만들고, Container Manager → **레지스트리 → 설정 → 추가**에 `https://ghcr.io`, GitHub 아이디, 토큰을 등록합니다.
3. **컨테이너 실행**: Container Manager → **프로젝트** → **생성** → 위 폴더 선택 (`docker-compose.yml`을 자동으로 사용)
4. **HTTPS 설정 (권장)**:
   - DSM **제어판** → **보안** → **인증서**에서 도메인용 Let's Encrypt 인증서 발급 (공유기 80번 포트 포워딩 필요)
   - **제어판** → **로그인 포털** → **고급** → **역방향 프록시**: 소스 `HTTPS / 내도메인 / 443` → 대상 `HTTP / localhost / 3000`
   - 공유기에서 443 포트를 NAS로 포워딩
   - 공인 IP 갱신(DuckDNS 등)은 NAS에서 별도 컨테이너로 관리합니다
5. 도메인으로 접속해서 첫 계정을 만듭니다.

### 자동 업데이트 (DSM 작업 스케줄러)

[deploy/nas-auto-update.sh](deploy/nas-auto-update.sh)를 주기적으로 실행하면 push부터 NAS 반영까지 자동으로 이어집니다. GHCR에 **새 이미지가 있을 때만** 아래를 하고, 없으면 바로 끝납니다.

1. 컨테이너 중지
2. `data` 폴더를 `/volume1/docker/backup/game-search/data-날짜시각.tar.gz`로 백업 (최근 10개 보관)
3. 새 이미지로 시작, 쓰지 않는 옛 이미지 정리

DB가 쓰이는 중에 복사하면 깨질 수 있어서 멈춘 상태에서 백업하고, DB 구조가 바뀌는 버전도 반영 직전 백업이 항상 남습니다.

**설정**: 스크립트를 앱 폴더나 그 안의 `deploy/`에 두고(`docker-compose.yml`이 있는 폴더를 자동으로 찾음, 백업 위치는 스크립트 맨 위 `BACKUP_DIR`), DSM **제어판 → 작업 스케줄러 → 생성 → 예약된 작업 → 사용자 정의 스크립트**에서
- 사용자: `root`
- 일정: 매일, 10분마다 반복
- 스크립트: `sh /volume1/docker/game-search/deploy/nas-auto-update.sh` (앱 폴더에 바로 두었다면 `deploy/` 빼고)

> 스크립트는 리눅스 줄바꿈(LF)이어야 합니다. 저장소의 `.gitattributes`가 `.sh` 파일을 LF로 유지하니, 윈도우에서 편집하지 말고 그대로 올리세요.

### 백업 / 수동 업데이트

- 자동 업데이트를 쓰지 않는다면 `data/game-search.db*` 파일을 직접 백업하세요 (Hyper Backup 추천). **업데이트 전에는 꼭 백업하세요** — 새 버전이 처음 실행될 때 DB 구조를 자동으로 바꿀 수 있습니다.
- 수동 반영: GitHub **Actions** 탭에서 빌드가 끝난 걸 확인한 뒤, Container Manager → **프로젝트** → 이 프로젝트 → **중지** 후 **시작** (`pull_policy: always`라 시작할 때 새 이미지를 받아옵니다)
- 컨테이너가 `data` 폴더에 쓰지 못하면(`attempt to write a readonly database`): `docker-compose.yml`의 `user:`에 NAS 사용자의 UID:GID를 넣으세요(SSH에서 `id`로 확인).

## 사용한 그림

프로필의 '블롭' 이모지는 [Blobmoji](https://github.com/C1710/blobmoji) 그림이며 Apache License 2.0을 따릅니다. 자세한 내용은 [public/blobmoji](public/blobmoji/README.md)에 있습니다.

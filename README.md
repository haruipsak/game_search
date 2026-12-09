# 🎮 Game Search

친구들끼리 Steam / Xbox(Game Pass) / Epic / PlayStation / Nintendo 게임 라이브러리를 한곳에서 조회하는 사이트입니다.
Next.js(React) 단일 앱 + SQLite 구성이고, 시놀로지 NAS에 Docker로 올려서 쓰는 것을 전제로 합니다.

## 기능

- **내 라이브러리**: 모든 플랫폼 통합 목록. 여러 플랫폼에 있는 같은 게임은 하나로 묶고 플랫폼 뱃지로 표시. 검색, 플랫폼 필터, 플레이 시간순/최근 플레이순 정렬
- **누가 갖고 있지?**: 게임 이름으로 검색하면 어떤 친구가 어떤 플랫폼에서 갖고 있는지 표시
- **친구들**: 친구별 라이브러리 보기 (각자 비공개 설정 가능)
- **Game Pass 카탈로그**: 한국 스토어 기준 현재 Game Pass 게임 목록 (PC/콘솔), 친구 중 누가 해봤는지 표시
- **계정 연결**: 토큰은 AES-256-GCM으로 암호화해서 저장

## 플랫폼별 연동 방식

| 플랫폼 | 방식 | 불러오는 내용 | 비고 |
|---|---|---|---|
| Steam | 공식 Web API (`GetOwnedGames`) | 보유 게임, 플레이 시간 | 관리자가 `STEAM_API_KEY` 설정. 각자 프로필/게임 세부정보를 공개로 |
| Xbox | [OpenXBL](https://xbl.io) API 키 | 플레이 기록이 있는 게임 (Game Pass 포함) | 각자 키 발급. 무료 플랜은 시간당 호출 제한 있음 |
| Game Pass | MS 공개 카탈로그 | 현재 카탈로그 전체 | 로그인 불필요, 12시간마다 자동 갱신 |
| Epic | Legendary 런처의 인증코드 방식 | 보유 게임, 플레이 시간 | 비공식. 토큰 만료 시 다시 연결 |
| PlayStation | NPSSO 토큰 + [`psn-api`](https://github.com/achievements-app/psn-api) | 플레이 기록이 있는 게임 (PS4/PS5) | 비공식. 약 2개월마다 다시 연결 |
| Nintendo | 직접 입력 | — | 공개 API 없음. 여러 줄 한꺼번에 붙여넣기 가능 |

> Epic과 PSN은 비공식 방식이라 플랫폼 정책이 바뀌면 예고 없이 안 될 수 있어요.

## 로컬 개발

```bash
cp .env.example .env    # 값 채우기
npm install
npm run dev             # http://localhost:3000
```

내장 `node:sqlite` 모듈을 쓰기 때문에 Node 22.13 이상이 필요합니다.

## 시놀로지 NAS 배포

1. **프로젝트 복사**: File Station이나 `git clone`으로 이 폴더를 공유폴더(예: `/volume1/docker/game-search`)에 올립니다.
2. **`.env` 만들기**: `.env.example`을 `.env`로 복사하고 `APP_SECRET`, `INVITE_CODE`, `STEAM_API_KEY`, DuckDNS 값을 채웁니다.
3. **컨테이너 실행**:
   - Container Manager → **프로젝트** → **생성** → 위 폴더 선택 (`docker-compose.yml`을 자동으로 사용)
   - 또는 SSH로: `cd /volume1/docker/game-search && sudo docker compose up -d --build`
4. **HTTPS 설정 (권장)**:
   - DSM **제어판** → **보안** → **인증서**에서 `mygames.duckdns.org`용 Let's Encrypt 인증서 발급 (발급할 때 공유기에서 80번 포트 포워딩 필요)
   - **제어판** → **로그인 포털** → **고급** → **역방향 프록시**에 규칙 추가:
     - 소스: `HTTPS`, `mygames.duckdns.org`, 포트 `443`
     - 대상: `HTTP`, `localhost`, 포트 `3000`
   - 공유기에서 443 포트를 NAS로 포워딩
5. `https://mygames.duckdns.org` 접속. **처음 가입한 사람이 관리자**가 됩니다. 친구들에게 초대코드를 알려주세요.

### 백업 / 업데이트

- `data/game-search.db*` 파일을 백업하세요 (Hyper Backup 추천).
- 새 버전 반영: `sudo docker compose up -d --build`
- `APP_SECRET`을 바꾸면 저장된 플랫폼 토큰을 복호화할 수 없어서 모든 계정을 다시 연결해야 합니다.
- 컨테이너가 `data`에 쓰지 못하면 `docker-compose.yml`의 `user:` 주석을 풀고 NAS 사용자 UID:GID로 바꾸거나, `chown 1000:1000 data`로 폴더 소유자를 바꾸세요.

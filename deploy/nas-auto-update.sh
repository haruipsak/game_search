#!/bin/sh
# 같겜(gatgame) NAS 자동 업데이트 스크립트 (시놀로지 DSM 작업 스케줄러에서 root 로 주기 실행)
#
# GHCR 에 새 이미지가 올라왔을 때만:
#   1) 컨테이너 중지 → 2) data 폴더를 BACKUP_DIR 에 백업 (최근 10개 보관) → 3) 새 이미지로 시작
# 새 이미지가 없으면 아무것도 하지 않고 끝난다. 매 실행 결과는 BACKUP_DIR/update.log 에 한 줄씩 남는다.
set -eu

# 앱 폴더(docker-compose.yml, .env, data/)를 스크립트 위치에서 찾는다:
#   앱폴더/nas-auto-update.sh 또는 앱폴더/deploy/nas-auto-update.sh. 다른 곳에 두려면 직접 경로를 적는다
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
if [ -f "$SCRIPT_DIR/docker-compose.yml" ]; then
  APP_DIR=$SCRIPT_DIR
else
  APP_DIR=$(dirname "$SCRIPT_DIR")
fi
BACKUP_DIR=/volume1/docker/backup/game-search # DB 백업 위치 (File Station 의 docker/backup/game-search)
IMAGE=ghcr.io/haruipsak/game_search:latest
CONTAINER=game-search
KEEP_BACKUPS=10
LOG_LINES=500                                 # update.log 는 최근 이만큼만 유지

# 작업 스케줄러 환경에서도 docker 를 찾을 수 있게
PATH=/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH

mkdir -p "$BACKUP_DIR"
LOG="$BACKUP_DIR/update.log"
log() {
  echo "$(date '+%F %T') $*" | tee -a "$LOG"
}
# 중간에 실패하면 어디까지 갔는지 로그에 남기고, 멈춰 둔 컨테이너는 다시 켜 둔다
STEP=준비
on_exit() {
  code=$?
  if [ "$code" -ne 0 ]; then
    log "실패 (단계: $STEP, 종료 코드: $code)"
    if [ "$STEP" = 백업 ] && [ -n "${PROJECT:-}" ]; then
      $DC -p "$PROJECT" start >/dev/null 2>&1 || true
    fi
  fi
  tail -n "$LOG_LINES" "$LOG" > "$LOG.tmp" 2>/dev/null && mv "$LOG.tmp" "$LOG" || true
}
trap on_exit EXIT

if [ ! -f "$APP_DIR/docker-compose.yml" ]; then
  log "docker-compose.yml 을 찾지 못함: $APP_DIR (스크립트 맨 위 APP_DIR 확인)"
  exit 1
fi
cd "$APP_DIR"

# DSM 버전에 따라 docker compose(v2) 또는 docker-compose(v1)
if docker compose version >/dev/null 2>&1; then DC="docker compose"; else DC="docker-compose"; fi

# Container Manager 가 만든 프로젝트 이름은 폴더 이름과 다를 수 있다 → 실행 중인 컨테이너에서 읽는다
STEP=프로젝트확인
PROJECT=$(docker inspect --format '{{ index .Config.Labels "com.docker.compose.project" }}' "$CONTAINER" 2>/dev/null || true)
if [ -z "$PROJECT" ] || [ "$PROJECT" = "<no value>" ]; then
  PROJECT=$(basename "$APP_DIR")
fi

STEP=이미지확인
running=$(docker inspect --format '{{.Image}}' "$CONTAINER" 2>/dev/null || echo none)
docker pull -q "$IMAGE" >/dev/null
latest=$(docker image inspect --format '{{.Id}}' "$IMAGE")

if [ "$running" = "$latest" ]; then
  log "최신 상태 (프로젝트: $PROJECT, 이미지: $(echo "$latest" | cut -c8-19))"
  exit 0
fi

log "새 이미지 발견 → 백업 후 업데이트 (프로젝트: $PROJECT, $(echo "$running" | cut -c8-19) → $(echo "$latest" | cut -c8-19))"

# DB 파일이 쓰이는 중에 복사하면 깨질 수 있어서, 멈춘 상태에서 백업한다
STEP=중지
$DC -p "$PROJECT" stop
STEP=백업
backup="$BACKUP_DIR/data-$(date +%Y%m%d-%H%M%S).tar.gz"
tar czf "$backup" data
log "백업: $backup"

# 오래된 백업 정리 (최근 KEEP_BACKUPS 개만 남김)
i=0
for f in $(ls -1t "$BACKUP_DIR"/data-*.tar.gz); do
  i=$((i + 1))
  if [ "$i" -gt "$KEEP_BACKUPS" ]; then
    rm -f "$f"
  fi
done

STEP=시작
$DC -p "$PROJECT" up -d
STEP=정리
docker image prune -f >/dev/null # 쓰지 않는 옛 이미지 정리
log "업데이트 완료"

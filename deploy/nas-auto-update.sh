#!/bin/sh
# 게임 서재 NAS 자동 업데이트 스크립트 (시놀로지 DSM 작업 스케줄러에서 root 로 주기 실행)
#
# GHCR 에 새 이미지가 올라왔을 때만:
#   1) 컨테이너 중지 → 2) data 폴더를 BACKUP_DIR 에 백업 (최근 10개 보관) → 3) 새 이미지로 시작
# 새 이미지가 없으면 아무것도 하지 않고 끝난다.
set -eu

APP_DIR=/volume1/docker/game_search          # docker-compose.yml, .env, data/ 가 있는 폴더
BACKUP_DIR=/volume1/docker/backup/game-search # DB 백업 위치 (File Station 의 docker/backup/game-search)
IMAGE=ghcr.io/haruipsak/game_search:latest
CONTAINER=game-search
KEEP_BACKUPS=10

cd "$APP_DIR"

# DSM 버전에 따라 docker compose(v2) 또는 docker-compose(v1)
if docker compose version >/dev/null 2>&1; then DC="docker compose"; else DC="docker-compose"; fi

running=$(docker inspect --format '{{.Image}}' "$CONTAINER" 2>/dev/null || echo none)
docker pull -q "$IMAGE" >/dev/null
latest=$(docker image inspect --format '{{.Id}}' "$IMAGE")

if [ "$running" = "$latest" ]; then
  exit 0 # 이미 최신
fi

echo "$(date '+%F %T') 새 이미지 발견 → 백업 후 업데이트"

# DB 파일이 쓰이는 중에 복사하면 깨질 수 있어서, 멈춘 상태에서 백업한다
$DC stop
mkdir -p "$BACKUP_DIR"
backup="$BACKUP_DIR/data-$(date +%Y%m%d-%H%M%S).tar.gz"
tar czf "$backup" data
echo "$(date '+%F %T') 백업: $backup"

# 오래된 백업 정리 (최근 KEEP_BACKUPS 개만 남김)
i=0
for f in $(ls -1t "$BACKUP_DIR"/data-*.tar.gz); do
  i=$((i + 1))
  if [ "$i" -gt "$KEEP_BACKUPS" ]; then
    rm -f "$f"
  fi
done

$DC up -d
docker image prune -f >/dev/null # 쓰지 않는 옛 이미지 정리
echo "$(date '+%F %T') 업데이트 완료"

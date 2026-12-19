#!/usr/bin/env bash
# Image smoke test: builds the release image, starts it through compose.yml on a fresh
# database, and checks it the way an install would see it. Runs on the host. With
# SMOKE_IMAGE=ghcr.io/thebitbanger/gulgrir:<tag>, tests that image instead and keeps it.
set -euo pipefail
cd "$(dirname "$0")/.."

name=gulgrir-smoke-$$
# Built under compose.yml's own image name with a local-only tag, so pinning that tag in .env
# makes compose.yml's image line resolve to it.
repo=ghcr.io/thebitbanger/gulgrir
image=${SMOKE_IMAGE:-$repo:$name}
if [ -n "${SMOKE_IMAGE:-}" ] && { [[ $image != "$repo":* ]] || ! docker image inspect "$image" >/dev/null 2>&1; }; then
  echo "SMOKE_IMAGE must name an image on this host as $repo:<tag>; got: $image" >&2
  exit 1
fi
port=${SMOKE_PORT:-18765}
dir=$(mktemp -d)
status=0

compose() { (cd "$dir" && docker compose -p "$name" "$@"); }

cleanup() {
  compose down -v >/dev/null 2>&1 || true
  [ -n "${SMOKE_IMAGE:-}" ] || docker image rm "$image" >/dev/null 2>&1 || true
  rm -rf "$dir"
}
trap cleanup EXIT

check() {
  local what=$1
  shift
  if "$@"; then
    printf '[PASS] %s\n' "$what"
  else
    printf '[FAIL] %s\n' "$what"
    status=1
  fi
}

# Retries a command once a second for up to $1 seconds.
within() {
  local seconds=$1
  shift
  for _ in $(seq "$seconds"); do
    "$@" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

[ -n "${SMOKE_IMAGE:-}" ] || docker build -q -f docker/app/Dockerfile --target runtime -t "$image" . >/dev/null

# As an install: compose.yml unchanged in an empty directory, beside a .env holding only
# secrets, the first superuser, the port, a pinned version (SYS-V15) and an allowed host no
# check uses (SYS-V2). The override only shortens the image's health-check interval, which
# compose.yml doesn't set.
cat >"$dir/.env" <<EOF
GULGRIR_SECRET_KEY=$(head -c 48 /dev/urandom | base64 | tr -d '\n/+=')
GULGRIR_DB_PASSWORD=smoke
GULGRIR_ADMIN_USER=smoke
GULGRIR_ADMIN_PASSWORD=smoke-password
GULGRIR_PORT=$port
GULGRIR_VERSION=${image#"$repo":}
GULGRIR_ALLOWED_HOSTS=unused.example
EOF
cat >"$dir/compose.override.yml" <<EOF
services:
  app:
    healthcheck:
      interval: 1s
      start_period: 0s
EOF

start() { cp compose.yml "$dir/" && compose --progress quiet up -d; }
check "compose.yml, copied unchanged into an empty directory, starts the image (SYS-V15)" start
if [ $status -ne 0 ]; then
  compose logs 2>&1 || true
  exit $status
fi
app=$(compose ps -q app)

healthz() { curl -fsS "http://127.0.0.1:$port/healthz"; }
login_page() { curl -fsS -o /dev/null "http://127.0.0.1:$port/login/"; }
answers_200() { [ "$(curl -sS -o /dev/null -w '%{http_code}' "$@")" = 200 ]; }
sign_in_screen() {
  local html assets asset
  html=$(curl -fsS "http://127.0.0.1:$port/sign-in") || return 1
  assets=$(grep -oE '/assets/[^"]+' <<<"$html") || { echo "/sign-in names no assets" >&2; return 1; }
  for asset in $assets; do
    answers_200 "http://127.0.0.1:$port$asset" || { echo "$asset does not answer 200" >&2; return 1; }
  done
}
# Signs in as .env's administrator; Django redirects a visitor it doesn't recognize.
sign_in_opens_django() {
  curl -fsS -o /dev/null -c "$dir/cookies" --json '{"username":"smoke","password":"smoke-password"}' \
    "http://127.0.0.1:$port/api/session" || return 1
  answers_200 -b "$dir/cookies" "http://127.0.0.1:$port/my/items/"
}
# Signs in as the administrator through Django's own form, keeping the cookies.
django_sign_in() {
  local login="http://127.0.0.1:$port/login/" code
  rm -f "$dir/django-cookies"
  curl -fsS -o /dev/null -c "$dir/django-cookies" "$login" || return 1
  code=$(curl -sS -o /dev/null -w '%{http_code}' -b "$dir/django-cookies" -c "$dir/django-cookies" \
    -H "X-CSRFToken: $(csrf_token)" -d username=smoke -d password=smoke-password "$login")
  [ "$code" = 302 ] || { echo "POST /login/ answers $code, not 302" >&2; return 1; }
}
csrf_token() { awk '$6 == "csrftoken" { print $7 }' "$dir/django-cookies"; }
django_session_opens_api() {
  django_sign_in && answers_200 -b "$dir/django-cookies" "http://127.0.0.1:$port/api/timers"
}
django_shell() { docker exec "$app" python /app/src/manage.py shell -v 0 -c "$1"; }
# Both apps get the same session, so only the timer itself has to cross between them.
timer_crosses_apps() {
  local item entries
  django_sign_in || return 1
  item=$(django_shell '
from django.contrib.auth.models import User
from tracker.models import UserItem
user = User.objects.get(username="smoke")
print(UserItem.objects.create(user=user, is_project=True, title_override="Smoke").pk)') || return 1
  new_app() {
    answers_200 -b "$dir/django-cookies" --json "{\"item\": $item}" \
      "http://127.0.0.1:$port/api/timers/$1" || { echo "the new app does not $1 the timer" >&2; return 1; }
  }
  django() {
    answers_200 -b "$dir/django-cookies" -H "X-CSRFToken: $(csrf_token)" -X POST \
      "http://127.0.0.1:$port/my/items/$item/timer/$1/" || { echo "Django does not $1 the timer" >&2; return 1; }
  }
  has_entries() {
    entries=$(django_shell "
from tracker.models import UserItemHistory
print(UserItemHistory.objects.filter(user_item=$item, duration__isnull=False).count())")
    [ "$entries" = "$1" ] || { echo "the item has $entries entries, not $1" >&2; return 1; }
  }
  new_app start && django stop && has_entries 1 && django start && new_app stop && has_entries 2
}
# Only this request posts to Django's /login/ without its cookie, so only it can log that line.
refusal_is_logged() {
  local code
  code=$(curl -sS -o /dev/null -w '%{http_code}' -d username=smoke "http://127.0.0.1:$port/login/")
  [ "$code" = 403 ] || { echo "POST /login/ answers $code, not 403" >&2; return 1; }
  within 10 sh -c "docker logs $app 2>&1 | grep -qF 'Forbidden (CSRF cookie not set.): /login/'"
}
logs() { docker logs "$app" 2>&1; }
health() { docker inspect -f '{{.State.Health.Status}}' "$app"; }
running() { [ "$(docker inspect -f '{{.State.Running}}' "$app")" = true ]; }
is_health() { [ "$(health)" = "$1" ]; }

# Stops gunicorn's master without procps, which the slim image lacks.
kill_django() {
  docker exec "$app" python -c '
import os, signal
for pid in filter(str.isdigit, os.listdir("/proc")):
    try:
        cmd = open(f"/proc/{pid}/cmdline", "rb").read().split(b"\0")
    except OSError:
        continue
    if int(pid) != os.getpid() and any(b"gunicorn" in part for part in cmd):
        os.kill(int(pid), signal.SIGKILL)
'
}

check "the new app answers /healthz on the mapped port (SYS-V1)" within 90 healthz
check "Django answers through the front door (SYS-V2)" login_page
check "the sign-in screen is served (ACC-V4)" sign_in_screen
check "signing in on the new app opens Django's pages (ACC-V4)" sign_in_opens_django
check "a session from Django's sign-in opens the new app's API (ACC-V16)" django_session_opens_api
check "a timer started in one app stops in the other (TIM-V5)" timer_crosses_apps
check "the configuration report is in the container log (SYS-V6)" sh -c "docker logs $app 2>&1 | grep -q 'IN EFFECT'"
check "gunicorn's output is in the container log (SYS-V6)" sh -c "docker logs $app 2>&1 | grep -q 'Listening at'"
check "Django's refusals are in the container log (SYS-V20)" refusal_is_logged
check "the image's health check reports healthy (SYS-V12)" within 30 is_health healthy

kill_django || true
check "with Django dead the health check reports unhealthy (SYS-V12)" within 30 is_health unhealthy
check "with Django dead the container keeps running (SYS-V12)" running

if [ $status -ne 0 ]; then
  echo "--- container log ---"
  logs
fi
exit $status

#!/usr/bin/env bash
# Every check that gates a commit. Runs in the dev container via `make check`; prints one
# line per check, and a check's output only when it fails.
set -u
cd /workspace
# The bind-mounted repository belongs to another user, so every git call, gitleaks' included,
# must trust it.
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=safe.directory GIT_CONFIG_VALUE_0=/workspace
status=0
log=$(mktemp)
shipped=$(mktemp)

run() {
  local name=$1
  shift
  if "$@" >"$log" 2>&1; then
    printf '[PASS] %s\n' "$name"
  else
    status=1
    printf '[FAIL] %s\n' "$name"
    cat "$log"
  fi
}

# For the Django side's development tools and bandit, which only warn
# (docs/system/decisions/0017-a-known-hole-in-a-shipped-package-fails-the-check.md).
warn() {
  local name=$1
  shift
  if "$@" >"$log" 2>&1; then
    printf '[PASS] %s\n' "$name"
  else
    printf '[WARN] %s has findings; in the app container run: %s\n' "$name" "$*"
  fi
}

# SYS-V26: the audits marked "(shipped)" and pnpm's. pip-audit passes an empty list, and npm
# audit a lockfile missing a dependency, so each list is checked first.
audit_shipped_python() {
  python - >"$shipped" <<'EOF' && pip-audit --strict --no-deps --disable-pip -r "$shipped"
import sys
import tomllib

with open("poetry.lock", "rb") as lock:
    packages = tomllib.load(lock)["package"]
shipped = [f"{p['name']}=={p['version']}" for p in packages if "main" in p["groups"]]
if not shipped:
    sys.exit("poetry.lock has no package in its main group")
print("\n".join(shipped))
EOF
}

audit_shipped_npm() {
  npm ls --omit=dev --package-lock-only && npm audit --omit=dev
}

run "ruff check" ruff check src
run "ruff format" ruff format --check src
run "mypy" mypy src
run "djlint" djlint src/tracker/templates --lint
run "stylelint" stylelint "src/tracker/templates/**/*.html" "src/tracker/static/**/*.css"
warn "bandit" bandit -q -r src -c pyproject.toml
warn "pip-audit" pip-audit
warn "npm audit" npm audit
run "pip-audit (shipped)" audit_shipped_python
run "npm audit (shipped)" audit_shipped_npm
run "gitleaks (staged)" sh -c 'git diff --cached | gitleaks stdin --no-banner --redact --config .gitleaks.toml'
run "gitleaks (history)" gitleaks git --no-banner --redact --config .gitleaks.toml .
run "django check --deploy" env GULGRIR_DEBUG=false python /app/src/manage.py check --deploy
run "django tests" python /app/src/manage.py test
run "app install" pnpm -C app install --frozen-lockfile
run "pnpm audit" pnpm -C app audit --audit-level high
run "biome" pnpm -C app lint
run "tsc" pnpm -C app typecheck
run "app tests" pnpm -C app test
web_build=$(mktemp -d)
run "web build" pnpm -C app exec vite build web --outDir "$web_build" --emptyOutDir

rm -rf "$log" "$shipped" "$web_build"
exit $status

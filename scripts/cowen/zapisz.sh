#!/usr/bin/env bash
# Zapisuje notatki automatu w repo, a potem zamyka zgłoszenia filmów, które mają już notatkę.
set -euo pipefail
git config user.name "cowen-watcher"
git config user.email "actions@users.noreply.github.com"
git add docs/cowen
git diff --cached --quiet || git commit -q -m "Cowen: nowe notatki z odcinków [skip ci]"

# Prognozy da się przeliczyć, więc przy konflikcie w nich zostaje wersja z repo, a reszta (np. nowe transkrypcje) się zapisuje.
# Konflikt w innym pliku dalej przerywa zapis.
pobierz() {
  git pull --rebase -q && return 0
  local pliki
  pliki=$(git diff --name-only --diff-filter=U)
  [ -n "$pliki" ] || return 1
  if grep -qvE '^docs/cowen/(PROGNOZY\.md|prognozy\.json|prognozy/)' <<<"$pliki"; then return 1; fi
  xargs -d '\n' git checkout -q --ours -- <<<"$pliki" && xargs -d '\n' git add -- <<<"$pliki" && GIT_EDITOR=true git rebase --continue
}
for i in 1 2 3 4; do
  if pobierz && git push -q; then
    python scripts/cowen/filmy.py zamknij
    exit 0
  fi
  git rebase --abort 2>/dev/null || true
  sleep $((i * 5))
done
echo "Nie udało się wypchnąć notatek" >&2
exit 1

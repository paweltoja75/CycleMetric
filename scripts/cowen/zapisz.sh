#!/usr/bin/env bash
# Zapisuje notatki automatu w repo, a potem zamyka zgłoszenia filmów, które mają już notatkę.
set -euo pipefail
git config user.name "cowen-watcher"
git config user.email "actions@users.noreply.github.com"
git add docs/cowen
git diff --cached --quiet || git commit -q -m "Cowen: nowe notatki z odcinków [skip ci]"
for i in 1 2 3 4; do
  if git pull --rebase -q && git push -q; then
    python scripts/cowen/filmy.py zamknij
    exit 0
  fi
  git rebase --abort 2>/dev/null || true
  sleep $((i * 5))
done
echo "Nie udało się wypchnąć notatek" >&2
exit 1

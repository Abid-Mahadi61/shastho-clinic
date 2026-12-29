#!/usr/bin/env bash
# Downloads the newest reports of the main branch into ./artifacts for site/build.mjs.
# A report that is missing or expired is skipped; the page then says so instead of showing old numbers.
set -euo pipefail
out=${1:-artifacts}
mkdir -p "$out"

# Only runs of main started by a push, the schedule or by hand. A fork's pull request can also come from a
# branch called main, and its report must never be published here.
runs() { # workflow, how many
  gh run list --workflow "$1" --branch main --status completed --limit 60 \
    --json databaseId,event,conclusion,createdAt,url,headSha |
    jq -c --argjson n "$2" '[.[] | select(.event | IN("push", "schedule", "workflow_dispatch"))
      | select(.conclusion | IN("success", "failure"))] | .[:$n][]'
}

fetch() { # workflow, artifact, folder, how many
  local run id dir
  runs "$1" "$4" | while read -r run; do
    id=$(jq -r .databaseId <<<"$run")
    dir="$out/$3"
    [ "$4" -gt 1 ] && dir="$dir/$id"
    if gh run download "$id" --name "$2" --dir "$dir" 2>/dev/null; then
      echo "$run" >"$dir/run.json"
      echo "$1: run $id"
    else
      echo "$1: run $id has no artifact $2"
    fi
  done
}

fetch qa.yml qa-report qa 1
fetch qa-nightly.yml qa-nightly-report nightly 1
fetch evals.yml eval-report-mock evals-mock 1
fetch evals-nightly.yml eval-report-real-model evals-real 40

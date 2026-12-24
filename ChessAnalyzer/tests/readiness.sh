#!/usr/bin/env bash
# Run the helper directly from the workflow, without a Docker daemon.
set -euo pipefail
cd "$(dirname "$0")/../.."
url=http://127.0.0.1
source <(sed -n '/^          wait_for_json() {$/,/^          }$/p' .github/workflows/docker-image.yml)
declare -F wait_for_json >/dev/null
count=0
running=true
docker() { echo "$running"; }
sleep() { ((++count)); }
curl() {
  case $count in
    0) return 56 ;;
    1) return 7 ;;
    2) echo '' ;;
    3) echo '{"ok":false}' ;;
    4) echo '{"ok":true}'; return 56 ;;
    *) echo '{"ok":true}' ;;
  esac
}
wait_for_json /api/health '.ok == true'
[[ $count == 5 ]]
count=0
if wait_for_json /api/settings '.engine.ready == true'; then exit 1; fi
[[ $count == 30 ]]
count=0
running=false
if wait_for_json /api/health '.ok == true'; then exit 1; fi
[[ $count == 0 ]]
echo 'Readiness recovery, timeout and stopped-container tests passed.'

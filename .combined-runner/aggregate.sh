set -euo pipefail
cp "$RUNNER_TEMP/scripts"/aggregate-*.mjs .
node aggregate-journey.mjs

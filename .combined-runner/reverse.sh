set -euo pipefail
combined_dir=$PWD
pair_sha=$(git rev-parse 'v0.4.64^{commit}')
pair_dir="$RUNNER_TEMP/paired-source"
git worktree add --detach "$pair_dir" "$pair_sha"
(cd "$pair_dir" && pnpm install --frozen-lockfile && pnpm run build > "$RUNNER_TEMP/paired-build.log")
cp "$RUNNER_TEMP/scripts/reverse.mjs" "$combined_dir/combined-reverse.mjs"
node "$combined_dir/combined-reverse.mjs" "$pair_dir" "$pair_sha" "$(git rev-parse HEAD)"

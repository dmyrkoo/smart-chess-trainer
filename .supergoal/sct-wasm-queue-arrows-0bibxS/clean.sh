#!/usr/bin/env bash
# Cleanliness: added lines in src/ + tests/ since baseline (tracked diff + untracked files)
B=b2dda2e4e1dc4de037a46ec12b814311af26750b
{ git diff $B -- src tests | grep '^+' | grep -v '^+++'; for f in $(git ls-files --others --exclude-standard src tests); do sed 's/^/+/' "$f"; done; } > "${TMPDIR:-/tmp}/sg_added.txt"
echo "added_lines=$(wc -l < "${TMPDIR:-/tmp}/sg_added.txt")"
echo "console.log=$(grep -cE 'console\.(log|debug)' "${TMPDIR:-/tmp}/sg_added.txt")"
echo "debugger=$(grep -cE '\bdebugger\b' "${TMPDIR:-/tmp}/sg_added.txt")"
echo "TODO/FIXME=$(grep -cE 'TODO|FIXME' "${TMPDIR:-/tmp}/sg_added.txt")"
echo "changed_files=$(bash .supergoal/sct-wasm-queue-arrows-0bibxS/repo-state.sh changed-files $B | wc -l)"

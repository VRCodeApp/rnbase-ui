#!/bin/sh
# Replace the staged React package with another tarball and forget recorded resolutions.
set -eu
app=${1:?staged app}
archive=${2:?React tarball}
target="$app/node_modules/@rnbase-ui/react"
cp "$archive" "$app/rnbase-ui-react-0.1.0.tgz"
rm -rf "$target"
mkdir "$target"
tar -xzf "$app/rnbase-ui-react-0.1.0.tgz" --strip-components=1 -C "$target"
# Packed files share one fixed timestamp. Without a new one Metro reuses the previous transform.
find "$target" -type f -exec touch {} +
: > "$app/resolution.ndjson"

#!/usr/bin/env bash
# JUST (Java Utility Suite & TUI) CLI setup for macOS / Linux.
# Downloads the latest release assets and installs `just` (and a `desk` alias) onto PATH.
#
# Usage:
#   curl -fsSL https://github.com/ajaytainwala-dev/just/releases/latest/download/just-cli-setup.sh | bash
#   DESK_INSTALL_DIR="$HOME/bin" bash just-cli-setup.sh
set -euo pipefail

REPO="${DESK_REPO:-ajaytainwala-dev/just}"
INSTALL_DIR="${DESK_INSTALL_DIR:-$HOME/.local/bin}"
SHARE_ROOT="${XDG_DATA_HOME:-$HOME/.local/share}/desk"
API="https://api.github.com/repos/${REPO}/releases/latest"

echo "=== JUST CLI setup ==="

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "Error: required command '$1' not found" >&2
    exit 1
  }
}

need curl
need uname

OS="$(uname -s | tr '[:upper:]' '[:lower:]')"
ARCH="$(uname -m)"
case "$ARCH" in
  x86_64|amd64) ARCH_TAG="x86_64" ;;
  aarch64|arm64) ARCH_TAG="aarch64" ;;
  *) ARCH_TAG="$ARCH" ;;
esac

case "$OS" in
  linux*) PLATFORM="linux" ;;
  darwin*) PLATFORM="macos" ;;
  *)
    echo "Unsupported OS: $OS" >&2
    exit 1
    ;;
esac

echo "Platform: $PLATFORM ($ARCH_TAG)"
echo "Install dir: $INSTALL_DIR"
mkdir -p "$INSTALL_DIR" "$SHARE_ROOT"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Resolving latest release…"
RELEASE_JSON="$(curl -fsSL -H 'Accept: application/vnd.github+json' "$API")"
TAG="$(printf '%s' "$RELEASE_JSON" | sed -n 's/.*"tag_name":[[:space:]]*"\([^"]*\)".*/\1/p' | head -1)"
if [ -z "$TAG" ]; then
  echo "Error: could not determine latest release tag" >&2
  exit 1
fi
echo "Latest release: $TAG"

# Prefer platform-specific portable zip, then native binary names produced by CI.
# Do NOT fall back to portable.zip on macOS — that asset is the Linux jlink alias.
CANDIDATES=(
  "just-portable-${PLATFORM}.zip"
  "desk-portable-${PLATFORM}.zip"
  "just-native-${PLATFORM}"
  "desk-native-${PLATFORM}"
)
if [ "$PLATFORM" = "linux" ]; then
  CANDIDATES+=("just-portable.zip" "desk-portable.zip" "just" "desk")
fi

download_asset() {
  local name="$1"
  local url="https://github.com/${REPO}/releases/download/${TAG}/${name}"
  if curl -fsI -L "$url" >/dev/null 2>&1; then
    echo "Downloading $name…"
    curl -fL "$url" -o "$TMP/$name"
    return 0
  fi
  return 1
}

ASSET=""
for name in "${CANDIDATES[@]}"; do
  if download_asset "$name"; then
    ASSET="$name"
    break
  fi
done

if [ -z "$ASSET" ]; then
  echo "Error: no matching release asset for $PLATFORM. See https://github.com/${REPO}/releases/tag/${TAG}" >&2
  exit 1
fi

# Resolve the real portable root after unzip. Release zips nest under desk-portable/.
find_portable_root() {
  local root="$1"
  if { [ -x "$root/bin/just" ] || [ -x "$root/bin/desk" ]; } && [ -d "$root/runtime" ]; then
    printf '%s\n' "$root"
    return 0
  fi
  local nested
  for nested in "$root"/desk-portable "$root"/just-portable "$root"/*/ ; do
    [ -d "$nested" ] || continue
    if { [ -x "$nested/bin/just" ] || [ -x "$nested/bin/desk" ]; } && [ -d "$nested/runtime" ]; then
      printf '%s\n' "$nested"
      return 0
    fi
  done
  return 1
}

install_tui_into() {
  local dest_dir="$1"
  mkdir -p "$dest_dir"
  for tui_asset in "just-tui-${PLATFORM}" "desk-tui-${PLATFORM}"; do
    if download_asset "$tui_asset"; then
      cp "$TMP/$tui_asset" "$dest_dir/desk-tui"
      chmod +x "$dest_dir/desk-tui"
      echo "Installed TUI: $dest_dir/desk-tui"
      return 0
    fi
  done
  echo "Warning: TUI binary not available — TUI launch may be unavailable until it is installed." >&2
  return 1
}

write_path_wrapper() {
  local portable_bin="$1"
  local tui_bin="$2"
  for cmd_name in just desk; do
    cat > "$INSTALL_DIR/$cmd_name" << EOF
#!/bin/sh
# JUST CLI wrapper installed by just-cli-setup.sh
export DESK_TUI="\${DESK_TUI:-$tui_bin}"
exec "$portable_bin" "\$@"
EOF
    chmod +x "$INSTALL_DIR/$cmd_name"
  done
}

if [[ "$ASSET" == *.zip ]]; then
  need unzip
  unzip -q "$TMP/$ASSET" -d "$TMP/extract"

  PORTABLE_ROOT=""
  if PORTABLE_ROOT="$(find_portable_root "$TMP/extract")"; then
    echo "Portable root: $PORTABLE_ROOT"
    rm -rf "$SHARE_ROOT/portable"
    mkdir -p "$SHARE_ROOT"
    cp -R "$PORTABLE_ROOT" "$SHARE_ROOT/portable"
    if [ ! -x "$SHARE_ROOT/portable/bin/desk-tui" ]; then
      install_tui_into "$SHARE_ROOT/portable/bin" || true
    fi
    TUI_PATH="$SHARE_ROOT/portable/bin/desk-tui"
    PORTABLE_BIN="$SHARE_ROOT/portable/bin/desk"
    if [ -x "$SHARE_ROOT/portable/bin/just" ]; then
      PORTABLE_BIN="$SHARE_ROOT/portable/bin/just"
    fi
    chmod +x "$PORTABLE_BIN" 2>/dev/null || true
    write_path_wrapper "$PORTABLE_BIN" "$TUI_PATH"
  elif [ -x "$TMP/extract/just" ] || [ -x "$TMP/extract/desk" ]; then
    SRC="$TMP/extract/just"
    [ -x "$SRC" ] || SRC="$TMP/extract/desk"
    cp "$SRC" "$INSTALL_DIR/just"
    cp "$SRC" "$INSTALL_DIR/desk"
    chmod +x "$INSTALL_DIR/just" "$INSTALL_DIR/desk"
  else
    FOUND="$(find "$TMP/extract" -type f \( -name just -o -name desk -o -name desk-tui -o -name just-tui \) | head -1 || true)"
    if [ -z "$FOUND" ]; then
      echo "Error: zip did not contain a JUST portable layout or binary" >&2
      exit 1
    fi
    # Only copy a standalone binary when it is not the Java shell launcher alone.
    if head -c 2 "$FOUND" | grep -q $'#!'; then
      echo "Error: zip contained a launcher script without its runtime. Re-download $ASSET" >&2
      exit 1
    fi
    cp "$FOUND" "$INSTALL_DIR/just"
    cp "$FOUND" "$INSTALL_DIR/desk"
    chmod +x "$INSTALL_DIR/just" "$INSTALL_DIR/desk"
  fi
else
  # Standalone native / TUI asset — install as just and desk, and still try to fetch TUI name.
  cp "$TMP/$ASSET" "$INSTALL_DIR/just"
  cp "$TMP/$ASSET" "$INSTALL_DIR/desk"
  chmod +x "$INSTALL_DIR/just" "$INSTALL_DIR/desk"
  if [[ "$ASSET" == just-tui-* || "$ASSET" == desk-tui-* ]]; then
    cp "$INSTALL_DIR/just" "$INSTALL_DIR/desk-tui"
    chmod +x "$INSTALL_DIR/desk-tui"
    echo "Note: installed TUI-only binary. CLI commands need just-portable-${PLATFORM}.zip." >&2
  else
    install_tui_into "$INSTALL_DIR" || true
  fi
fi

case ":$PATH:" in
  *":$INSTALL_DIR:"*) ;;
  *)
    echo ""
    echo "Add to your shell profile:"
    echo "  export PATH=\"$INSTALL_DIR:\$PATH\""
    ;;
esac

echo ""
echo "Installed: $INSTALL_DIR/just (alias: $INSTALL_DIR/desk)"
if "$INSTALL_DIR/just" version >/dev/null 2>&1; then
  "$INSTALL_DIR/just" version || true
else
  echo "Warning: 'just version' failed — check the install output above." >&2
fi
echo "Done."

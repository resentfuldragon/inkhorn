#!/bin/sh
# Installs Inkhorn from this unpacked folder for you alone, without sudo:
# the program goes in ~/.local/share/inkhorn, with an entry and icon in the application menu.
#   ./install.sh              install (or update)
#   ./install.sh --uninstall  take it away again (your worlds in Documents/Inkhorn stay)
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
DATA=${XDG_DATA_HOME:-$HOME/.local/share}
APP=$DATA/inkhorn/app
BIN=$HOME/.local/bin
MENU=$DATA/applications/inkhorn.desktop
ICON=$DATA/icons/hicolor/512x512/apps/inkhorn.png

if [ "${1:-}" = "--uninstall" ]; then
  rm -rf "$DATA/inkhorn" "$MENU" "$ICON" "$BIN/inkhorn"
  command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$DATA/applications" >/dev/null 2>&1 || true
  echo "Inkhorn has been removed. Your worlds in Documents/Inkhorn are untouched."
  exit 0
fi
if [ "$HERE" = /opt/Inkhorn ]; then echo "Inkhorn is already installed from the .deb; there is nothing more to do."; exit 0; fi
if [ ! -x "$HERE/inkhorn" ]; then echo "Run this from the unpacked Inkhorn folder." >&2; exit 1; fi

mkdir -p "$DATA/inkhorn" "$BIN" "$DATA/applications" "$(dirname "$ICON")"
if [ "$HERE" != "$APP" ]; then rm -rf "$APP.new"; cp -a "$HERE" "$APP.new"; rm -rf "$APP"; mv "$APP.new" "$APP"; fi
cp "$APP/inkhorn.png" "$ICON"

# Recent Ubuntu lets only installed programs use the browser sandbox's user namespaces.
# Where that is so, Inkhorn starts without that sandbox (it never goes online and loads only its own pages).
cat > "$BIN/inkhorn" <<LAUNCH
#!/bin/sh
if unshare -Ur true 2>/dev/null; then exec "$APP/inkhorn" "\$@"; else exec "$APP/inkhorn" --no-sandbox "\$@"; fi
LAUNCH
chmod +x "$BIN/inkhorn"

cat > "$MENU" <<DESKTOP
[Desktop Entry]
Name=Inkhorn
Comment=A worldbuilding companion for writers and game makers, bound like an old book.
Exec=$BIN/inkhorn %U
Icon=inkhorn
Terminal=false
Type=Application
Categories=Office;
Keywords=writing;novel;worldbuilding;maps;timeline;
StartupWMClass=inkhorn
DESKTOP
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database "$DATA/applications" >/dev/null 2>&1 || true
echo "Inkhorn is installed. Find it in your application menu, or run $BIN/inkhorn."
echo "To remove it: $APP/install.sh --uninstall"

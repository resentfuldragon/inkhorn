#!/usr/bin/env bash
# Installs the finished Linux packages in release/ the way a person would, and checks each one starts.
# Used by .github/workflows/build.yml on Ubuntu; needs sudo for the .deb.
set -euo pipefail
cd "$(dirname "$0")/.."
ok() { echo "  ✓ $*"; }
# A program that is still running when the timeout ends (exit 124) has started properly.
stays_up() { set +e; timeout 25 xvfb-run -a "$@" >/tmp/inkhorn-run.log 2>&1; local c=$?; set -e; if [ $c -ne 124 ]; then cat /tmp/inkhorn-run.log; echo "  ✗ $* stopped with $c"; exit 1; fi; ok "$1 starts and keeps running"; }

echo ".deb"
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y ./release/inkhorn-linux-amd64.deb >/dev/null
test -x /opt/Inkhorn/inkhorn && test -L /usr/bin/inkhorn && ok "installed in /opt/Inkhorn, with /usr/bin/inkhorn"
grep -q '^Exec=/opt/Inkhorn/inkhorn' /usr/share/applications/inkhorn.desktop && ok "menu entry"
test -f /usr/share/icons/hicolor/512x512/apps/inkhorn.png && ok "icon"
test -f /opt/Inkhorn/resources/licences/THIRD-PARTY-LICENSES.txt && ok "licences"
stays_up inkhorn
INKHORN_EXE=/opt/Inkhorn/inkhorn npm run e2e -- write safety
sudo apt-get remove -y inkhorn >/dev/null && test ! -e /opt/Inkhorn/inkhorn && ok "removed again"

echo "AppImage"
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y libfuse2t64 >/dev/null 2>&1 || sudo DEBIAN_FRONTEND=noninteractive apt-get install -y libfuse2 >/dev/null
chmod +x release/Inkhorn-Linux-x86_64.AppImage
stays_up release/Inkhorn-Linux-x86_64.AppImage

echo ".tar.gz"
T=$(mktemp -d); tar xzf release/Inkhorn-Linux-x86_64.tar.gz -C "$T"
"$T"/*/install.sh
test -f ~/.local/share/applications/inkhorn.desktop && test -f ~/.local/share/icons/hicolor/512x512/apps/inkhorn.png && ok "menu entry and icon, without sudo"
rm -rf "$T"
stays_up ~/.local/bin/inkhorn
~/.local/share/inkhorn/app/install.sh --uninstall && test ! -e ~/.local/bin/inkhorn && ok "removed again"
echo "All Linux packages install and start."

#!/usr/bin/env bash
set -euo pipefail

die() {
    printf '%s\n' "$*" >&2
    exit 1
}

check_dependencies() {
    [[ -f node_modules/expo/bin/cli ]] || die "Install project dependencies first."
    [[ -d scripts/screenshots/node_modules/react-native-view-shot ]] ||
        die "Run npm ci --prefix scripts/screenshots --legacy-peer-deps --ignore-scripts first."
}

phone() {
    adb -s "$serial" "$@"
}

setting() {
    phone shell settings get global "$1" | tr -d '\r'
}

restore_setting() {
    local name=$1 original=$2
    if [[ $original == null ]]; then
        phone shell settings delete global "$name" >/dev/null || return 1
    else
        phone shell settings put global "$name" "$original" || return 1
    fi
    [[ $(setting "$name") == "$original" ]]
}

demo() {
    phone shell am broadcast -a com.android.systemui.demo --es command "$@" >/dev/null
}

check_phone() {
    serial=$(adb -d get-serialno)
    [[ -n $serial && $serial != unknown ]] || die "Connect one authorized USB phone."
    original_demo_allowed=$(setting sysui_demo_allowed)
    original_demo_on=$(setting sysui_tuner_demo_on)
    [[ $original_demo_on == 0 || $original_demo_on == null ]] || die "Demo mode is already active or unavailable."
    [[ $original_demo_allowed =~ ^(0|1|null)$ ]] || die "Cannot read demo mode settings."
    phone shell pm path host.exp.exponent | grep -q '^package:' || die "Install Expo Go first."
}

restore_demo_mode() {
    local restored=true
    restore_setting sysui_tuner_demo_on "$original_demo_on" || restored=false
    restore_setting sysui_demo_allowed "$original_demo_allowed" || restored=false
    if ! $restored; then
        printf 'Check Developer options. Restore sysui_tuner_demo_on=%s and sysui_demo_allowed=%s.\n' \
            "$original_demo_on" "$original_demo_allowed" >&2
        return 1
    fi
    echo "Restored and verified both demo switches."
}

cleanup() {
    local status=$?
    trap - EXIT
    trap '' HUP INT TERM
    set +e

    if $restore_demo_on_exit; then
        demo exit || status=1
        restore_demo_mode || status=1
    fi
    if $stop_expo_on_exit; then
        phone shell am force-stop host.exp.exponent || status=1
    fi
    if $port_forwarded; then
        phone reverse --remove "tcp:$port" || status=1
    fi
    if [[ -n $metro_pid ]]; then
        kill "$metro_pid" 2>/dev/null
        wait "$metro_pid" 2>/dev/null
    fi
    rm -rf -- "$work" || status=1
    exit "$status"
}

prepare_preview() {
    local ref=$1 tag=$2
    mkdir -p "$preview/src/hooks"
    git archive "$ref" package.json tsconfig.json src/app src/components src/constants src/lib/ip.ts |
        tar -x -C "$preview"

    ln -s "$PWD/node_modules" "$preview/node_modules"
    ln -s "$PWD/scripts/screenshots/node_modules" "$preview/capture-tools"
    mv "$preview/src/app/index.tsx" "$preview/src/home.tsx"
    sed -e "s/PREVIEW_PORT/$port/g" -e 's|@/app/index|@/home|g' \
        scripts/screenshots/index.jsx >"$preview/src/app/index.jsx"
    cp scripts/screenshots/use-*.js "$preview/src/hooks/"
    cp scripts/screenshots/metro.config.js "$preview/"

    local theme="$preview/src/constants/theme.ts"
    sed -i "s/StyleSheet, useColorScheme, useWindowDimensions/StyleSheet, useWindowDimensions/" "$theme"
    sed -i "1i import { useColorScheme } from '@/hooks/use-theme-preference';" "$theme"
    printf '{"expo":{"name":"IP preview","slug":"ip-preview","version":"%s","plugins":["expo-router"],"orientation":"portrait"}}\n' \
        "${tag#v}" >"$preview/app.json"
}

wait_for() {
    local deadline=$((SECONDS + 100))
    until "$@"; do
        if ! kill -0 "$metro_pid" 2>/dev/null || ((SECONDS > deadline)); then
            tail -n 25 "$work/metro.log" >&2
            die "Preview did not become ready. Check Expo Go and unlock the phone."
        fi
        sleep 0.5
    done
}

start_preview() {
    local tag=$1
    (
        cd "$preview"
        export CI=1 EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1 EXPO_NO_DOTENV=1
        export TMPDIR="$work" REACT_NATIVE_PACKAGER_HOSTNAME=127.0.0.1
        exec node node_modules/expo/bin/cli start --localhost --go --max-workers 2 --port "$port"
    ) >"$work/metro.log" 2>&1 &
    metro_pid=$!
    echo "Starting the $tag preview with Kyiv example data."
    wait_for grep -q 'Waiting on' "$work/metro.log"
}

open_preview() {
    phone reverse --no-rebind "tcp:$port" "tcp:$port"
    port_forwarded=true

    stop_expo_on_exit=true
    phone shell am start -a android.intent.action.VIEW -d "exp://127.0.0.1:$port" -p host.exp.exponent >/dev/null
    wait_for test -f "$work/ready"
    phone shell 'dumpsys window | grep "mCurrentFocus=.*host.exp.exponent/" >/dev/null' || die "Expo Go is not in front."
}

enable_demo_mode() {
    restore_demo_on_exit=true
    phone shell settings put global sysui_demo_allowed 1
    phone shell settings put global sysui_tuner_demo_on 1
    demo enter
    demo clock --es hhmm 1000
    demo notifications --es visible false
    [[ $(setting sysui_tuner_demo_on) == 1 ]] || die "System UI demo mode is unavailable."
}

capture_screenshots() {
    local output=$1 scheme file
    touch "$work/capture"
    for scheme in light dark; do
        file="$work/home-$scheme.png"
        wait_for test -f "$file"
        node - "$file" <<'JS'
const { width, height } = require('pngjs').PNG.sync.read(require('node:fs').readFileSync(process.argv[2]));
if (width >= height) throw Error('Expected a portrait screenshot.');
console.log(require('node:path').basename(process.argv[2]), width, height);
JS
        cp "$file" "$output/"
    done
    if cmp -s "$output/home-light.png" "$output/home-dark.png"; then
        die "Themes look identical."
    fi
}

cd "$(dirname "$0")/.."
[[ $# == 1 && $1 =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Usage: bash scripts/screenshots.sh vX.Y.Z"
tag=$1
ref=$(git rev-parse --verify "refs/tags/$tag^{commit}")
check_dependencies
check_phone

work=$(mktemp -d /tmp/ip-preview.XXXXXXXX)
preview=$work/app
port=$((18000 + RANDOM % 10000))
port_forwarded=false
stop_expo_on_exit=false
restore_demo_on_exit=false
metro_pid=
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

prepare_preview "$ref" "$tag"
start_preview "$tag"
open_preview

output=$(mktemp -d /tmp/ip-screenshots.XXXXXXXX)
enable_demo_mode
capture_screenshots "$output"
echo "Review the sample data and layout in $output"

#!/usr/bin/env bash
set -euo pipefail

readonly package=dev.sprytnyk.ip.sample
readonly activity="$package/dev.sprytnyk.ip.MainActivity"

die() {
    printf '%s\n' "$*" >&2
    exit 1
}

phone() {
    adb -s "$serial" "$@"
}

read_setting() {
    phone shell settings get global "$1" | tr -d '\r'
}

check_phone() {
    local installed
    serial=$(adb -d get-serialno) || die "Connect one authorized USB phone."
    [[ -n $serial && $serial != unknown ]] || die "Connect one authorized USB phone."

    original_demo_allowed=$(read_setting sysui_demo_allowed)
    original_demo_on=$(read_setting sysui_tuner_demo_on)
    [[ $original_demo_on == 0 || $original_demo_on == null ]] || die "Demo mode is already active or unavailable."
    [[ $original_demo_allowed =~ ^(0|1|null)$ ]] || die "Cannot read demo mode settings."

    installed=$(phone shell pm list packages "$package" | tr -d '\r')
    if grep -Fxq "package:$package" <<<"$installed"; then
        die "The sample app is already installed. Leave it untouched."
    fi
}

demo() {
    phone shell am broadcast -a com.android.systemui.demo --es command "$@" >/dev/null
}

enable_demo_mode() {
    restore_demo_on_exit=true
    phone shell settings put global sysui_demo_allowed 1
    phone shell settings put global sysui_tuner_demo_on 1
    demo enter
    demo clock --es hhmm 1000
    demo notifications --es visible false
    [[ $(read_setting sysui_tuner_demo_on) == 1 ]] || die "System UI demo mode is unavailable."
}

restore_setting() {
    local name=$1 original=$2
    if [[ $original == null ]]; then
        phone shell settings delete global "$name" >/dev/null || return 1
    else
        phone shell settings put global "$name" "$original" || return 1
    fi
    [[ $(read_setting "$name") == "$original" ]]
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
    local status=$1
    trap - EXIT
    trap '' HUP INT TERM
    set +e

    if $restore_demo_on_exit; then
        demo exit || status=1
        restore_demo_mode || status=1
    fi
    if $installed_sample; then
        phone uninstall "$package" || status=1
    fi
    exit "$status"
}

show_theme() {
    local theme=$1
    phone shell am start -S -W -n "$activity" --es theme "$theme" |
        grep 'Status: ok' || die "Could not start IP sample in $theme mode."
    sleep 2
    phone shell 'dumpsys window | grep "mCurrentFocus=.*dev\.sprytnyk\.ip\.sample/" >/dev/null' ||
        die "Unlock the phone and bring IP sample to the front."
}

capture() {
    local theme=$1 file=$2 signature
    show_theme "$theme"
    phone exec-out screencap -p >"$file"
    signature=$(od -An -tx1 -N8 "$file" | tr -d ' \n')
    [[ $signature == 89504e470d0a1a0a ]] || die "Invalid PNG screenshot in $file"
}

cd "$(dirname "$0")/.."
[[ $# == 1 && $1 =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Usage: bash scripts/screenshots.sh vX.Y.Z"
tag=$1
./gradlew --offline :app:assembleSample -PversionName="${tag#v}"
check_phone

output=$(mktemp -d /tmp/ip-screenshots.XXXXXXXX)
light="$output/home-light.png"
dark="$output/home-dark.png"
installed_sample=false
restore_demo_on_exit=false
trap 'cleanup "$?"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP

phone install -R app/build/outputs/apk/sample/app-sample.apk
installed_sample=true
enable_demo_mode
capture light "$light"
capture dark "$dark"
if cmp -s "$light" "$dark"; then
    die "Themes look identical."
fi
echo "Review the sample data and layout in $output"

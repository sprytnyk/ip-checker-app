#!/usr/bin/env bash
set -euo pipefail

die() {
    printf '%s\n' "$*" >&2
    exit 1
}

latest_build_tools() {
    local sdk=${ANDROID_HOME:-"$HOME/Android/Sdk"}
    find "$sdk/build-tools" -mindepth 1 -maxdepth 1 -type d |
        grep -E '/[0-9]+\.[0-9]+\.[0-9]+$' |
        sort -V | tail -n 1
}

check_permissions() {
    local badging=$1 permission
    for permission in INTERNET ACCESS_NETWORK_STATE; do
        grep -Fq "uses-permission: name='android.permission.$permission'" <<<"$badging" ||
            die "Missing required permission android.permission.$permission"
    done

    if grep '^uses-permission:' <<<"$badging" |
        grep -Fv -e "name='android.permission.INTERNET'" \
            -e "name='android.permission.ACCESS_NETWORK_STATE'" \
            -e "name='dev.sprytnyk.ip.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'"; then
        die "Unexpected APK permissions listed above"
    fi
}

check_manifest() {
    local badging=$1
    grep -E '^(package:|sdkVersion:|targetSdkVersion:|uses-permission:|native-code:)' <<<"$badging" ||
        die "No package information in aapt output"
    grep -q "^package: name='dev.sprytnyk.ip' " <<<"$badging" ||
        die "Expected package dev.sprytnyk.ip"
    check_permissions "$badging"
    if grep -q '^application-debuggable' <<<"$badging"; then
        die "APK is debuggable"
    fi
}

check_contents() {
    local files
    files=$(unzip -Z1 "$1")
    if grep -Ei 'index.android.bundle|lib(hermes|reactnative|jsi|expo).*\.so' <<<"$files"; then
        die "Unexpected React Native or Expo files listed above"
    fi
}

check_size() {
    local apk=$1 size limit=5000000
    size=$(stat -c %s "$apk")
    printf '%s bytes\n' "$size"
    sha256sum "$apk"
    ((size < limit)) || die "APK must be smaller than $limit bytes"
}

apk=${1:?Specify an APK}
tools=$(latest_build_tools) || die "No stable Android build tools found. Check ANDROID_HOME."
"$tools/apksigner" verify --verbose "$apk"
badging=$("$tools/aapt" dump badging "$apk")
check_manifest "$badging"
check_contents "$apk"
check_size "$apk"

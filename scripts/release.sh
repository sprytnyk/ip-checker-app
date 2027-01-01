#!/usr/bin/env bash
set -euo pipefail
set -C
shopt -s nullglob dotglob

readonly release_fingerprint=6F2BA159E2EB5B08C4E217FAC00C0F0D647BD3C6

die() {
    printf '%s\n' "$*" >&2
    exit 1
}

usage() {
    cat <<'HELP'
Run bash scripts/release.sh COMMAND from the repository root.

  inventory                List local and GitHub tags, releases, drafts and files
  check PREVIOUS           Check main and commit signatures after a fetch
  check-tag TAG [--local]  Verify the tag and commit. Use --local before pushing.
  prepare TAG              Verify the pushed tag and prepare a temporary checkout
  build TAG CHECKOUT       Run a local EAS preview build after npm ci in CHECKOUT
  verify TAG PREVIOUS      Verify the APK, signing certificate and checksums

Use vX.Y.Z tags and - for PREVIOUS only on the first release.
Build uses JAVA_HOME or Java on PATH. Set ANDROID_HOME for a custom SDK.
Verify uses the newest stable build tools with aapt and apksigner.
Prepare and build preserve RELEASE_NOTES.md and refuse other existing files.
Review and approve each step separately. Build increments the remote versionCode.
Push, tag creation, checksum signing and GitHub publication stay manual.
HELP
}

valid_tag() {
    [[ $1 =~ ^v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || die "Invalid tag $1"
}

check_signature() {
    awk -v key="$release_fingerprint" '
        $2 == "VALIDSIG" && $NF == key { valid++ }
        $2 ~ /^(BADSIG|ERRSIG|EXPSIG|EXPKEYSIG|REVKEYSIG)$/ { bad++ }
        END { exit !(valid == 1 && !bad) }
    ' || die 'Missing or invalid signature for the release key'
}

inventory() {
    local repo dir
    repo=$(gh repo view --json nameWithOwner,viewerPermission --jq '[.nameWithOwner,.viewerPermission] | join(" ")')
    [[ $repo =~ ^sprytnyk/ip-checker-app\ (ADMIN|MAINTAIN|WRITE)$ ]] || die 'Check repository and draft access'
    git for-each-ref --format='%(objectname) %(refname)' 'refs/tags/v*'
    git ls-remote --refs --tags origin 'v*'
    gh api --paginate 'repos/{owner}/{repo}/releases?per_page=100' \
        --jq '.[] | [.tag_name,.draft,.prerelease,.published_at,.html_url] | @tsv'
    for dir in dist/v*/; do
        ls -la "$dir"
    done
}

check_main() {
    local previous=$1 range=HEAD
    git status --short --branch
    [[ $(git branch --show-current) == main ]] || die 'Expected main'
    git diff --quiet HEAD -- || die 'Tracked changes remain'
    git merge-base --is-ancestor origin/main HEAD || die 'Fetch and reconcile origin/main'

    if [[ $previous != - ]]; then
        valid_tag "$previous"
        git merge-base --is-ancestor "refs/tags/$previous" HEAD || die 'Previous tag is not an ancestor'
        range="refs/tags/$previous..HEAD"
    fi

    git verify-commit --raw HEAD 2>&1 | check_signature
    git log --format='%h %G? %GP %s' "$range" | awk -v key="$release_fingerprint" '
        { print }
        $2 != "G" || $3 != key { bad++ }
        END { exit !(NR && !bad) }
    ' || die 'No new commits or a commit signature failed'
    git rev-parse HEAD
}

verify_tag() {
    local ref="refs/tags/$tag" remote
    valid_tag "$tag"
    tag_id=$(git rev-parse --verify "$ref")
    if [[ ${1:-} != --local ]]; then
        remote=$(git ls-remote --refs origin "$ref")
        [[ $remote == "$tag_id"$'\t'"$ref" ]] || die 'Remote tag mismatch'
    fi

    git verify-tag --raw "$tag_id" 2>&1 | check_signature
    git cat-file tag "$tag_id" | sed -n '3p' | grep -Fxq "tag $tag" || die 'Signed tag name mismatch'
    commit=$(git rev-parse --verify "$tag_id^{commit}")
    git verify-commit --raw "$commit" 2>&1 | check_signature
    printf '%s %s %s\n' "$tag" "$tag_id" "$commit"
}

check_build_output() {
    local stage=$1 file
    mkdir -p "$output"
    for file in "$output"/*; do
        [[ -f $file && ! -L $file ]] || die "Unexpected file $file"
        [[ $file == "$output/RELEASE_NOTES.md" ]] && continue
        [[ $stage == after && $file == *.apk ]] || die "Unexpected file $file"
    done
}

android_sdk() {
    local sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
    if [[ -z $sdk ]]; then
        case $OSTYPE in
            darwin*) sdk="$HOME/Library/Android/sdk" ;;
            *) sdk="$HOME/Android/Sdk" ;;
        esac
    fi
    [[ $sdk == /* && -d $sdk ]] || die 'Set ANDROID_HOME to the absolute Android SDK directory'
    printf '%s\n' "$sdk"
}

build_tools() {
    local sdk dir latest
    sdk=$(android_sdk) || return 1
    latest=$(
        for dir in "$sdk"/build-tools/*; do
            [[ ${dir##*/} =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || continue
            [[ -f $dir/aapt && -x $dir/aapt && -f $dir/apksigner && -x $dir/apksigner ]] || continue
            printf '%s\n' "$dir"
        done | LC_ALL=C sort -V | tail -n 1
    ) || return 1
    [[ -n $latest ]] || die "No stable Android build tools with aapt and apksigner in $sdk/build-tools"
    printf '%s\n' "$latest"
}

checkout_versions() {
    node - "$version" "$1" <<'JS'
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const [version, mode] = process.argv.slice(2)
const edits = []
const versions = new Set()
for (const file of ['app.json', 'package.json', 'package-lock.json']) {
  assert(fs.lstatSync(file).isFile())
  const original = execFileSync('git', ['show', 'HEAD:' + file], { encoding: 'utf8' })
  const data = JSON.parse(original)
  const targets = [file === 'app.json' ? data.expo : data]
  if (file === 'package-lock.json') targets.push(data.packages[''])
  let updated = original
  for (const target of targets) {
    versions.add(target.version)
    target.version = version
    updated = updated.replace('"version": "0.0.0"', '"version": "' + version + '"')
  }
  assert.deepEqual(JSON.parse(updated), data)
  assert.equal(fs.readFileSync(file, 'utf8'), mode === 'prepare' ? original : updated)
  if (updated !== original) edits.push([file, updated])
}
assert(versions.size === 1 && (versions.has('0.0.0') || versions.has(version)))
if (mode === 'prepare') for (const [file, text] of edits) fs.writeFileSync(file, text)
JS
}

prepare() {
    local scratch
    check_build_output before
    scratch=$(mktemp -d /tmp/android-release.XXXXXXXX)
    printf 'Checkout %s\nOutput %s\n' "$scratch" "$output"

    git init -q "$scratch"
    git -C "$scratch" fetch --depth=1 --no-tags --no-recurse-submodules \
        "$root" "refs/tags/${tag}:refs/tags/${tag}"
    git -C "$scratch" checkout --detach "refs/tags/$tag"
    cd "$scratch"

    [[ $(git rev-parse HEAD) == "$commit" && $(git rev-parse "refs/tags/$tag") == "$tag_id" ]] || die 'Checkout mismatch'
    checkout_versions prepare
    git diff
}

print_build_record() {
    printf 'tag_id=%s\ncommit=%s\nsha256=%s\n' "$tag_id" "$commit" "$1"
}

check_checkout() {
    local scratch=$1
    [[ $(git rev-parse --show-toplevel) == "$scratch" && $(git rev-parse HEAD) == "$commit" ]] || die 'Wrong checkout'
    [[ $(git rev-parse "refs/tags/$tag") == "$tag_id" && -d node_modules ]] || die 'Check tag and npm ci'
    git diff --cached --quiet
    git diff --quiet HEAD -- . ':!app.json' ':!package.json' ':!package-lock.json'
    [[ -z $(git ls-files --others --exclude-standard) ]] || die 'Unexpected checkout files'
    checkout_versions verify
}

save_build() {
    local files digest
    check_build_output after
    cd "$output"
    files=(*.apk)
    [[ ${#files[@]} == 1 && -s ${files[0]} ]] || die 'Expected one APK'
    if [[ ${files[0]} != "$apk" ]]; then
        mv -n -- "${files[0]}" "$apk"
    fi
    digest=$(sha256sum -- "$apk")
    print_build_record "${digest%% *}" >BUILD_RECORD
}

build() {
    local scratch=$1 sdk
    [[ $scratch =~ ^/tmp/android-release\.[a-zA-Z0-9]{8}$ && ! -L $scratch ]] || die 'Invalid checkout path'
    check_build_output before
    sdk=$(android_sdk)
    cd "$scratch"
    check_checkout "$scratch"

    ANDROID_HOME="$sdk" EAS_LOCAL_BUILD_ARTIFACTS_DIR="$output" \
        npx eas-cli@latest build -p android --profile preview --local --non-interactive
    save_build
}

check_previous_release() {
    local previous=$1 prior_apk=$2
    valid_tag "$previous"
    printf '%s\n' "$previous" "$tag" | LC_ALL=C sort -V -C -u || die "Invalid previous version $previous"
    git merge-base --is-ancestor "refs/tags/$previous" "$commit" || die 'Previous tag is not an ancestor'
    [[ ! -L $root/dist/$previous && -f $prior_apk && ! -L $prior_apk ]] ||
        die 'Expected a regular previous APK'
}

check_release_files() {
    local file
    for file in *; do
        [[ -f $file && ! -L $file ]] || die "Unexpected file $file"
        case $file in
            "$apk" | BUILD_RECORD | SHA256SUMS | SHA256SUMS.asc | RELEASE_NOTES.md) ;;
            *) die "Unexpected file $file" ;;
        esac
    done
}

check_identity() {
    local tools=$1 package=$2 file=$3 expected=$4 identity
    identity=$("$tools/aapt" dump badging "$file" | sed -n '1p')
    printf '%s\n' "$identity"
    [[ $identity == "package: name='$package' "* && " $identity " == *" versionName='$expected' "* ]] ||
        die "APK identity mismatch for $file"
}

certificate() {
    local tools=$1 file=$2
    "$tools/apksigner" verify --print-certs "$file" |
        awk '/certificate SHA-256 digest:/ && length($NF) == 64 { print $NF; found++ } END { exit !found }' |
        sort -u
}

verify_identity_and_signing() {
    local previous=$1 prior_apk=$2 tools package current prior
    tools=$(build_tools)
    package=$(git -C "$root" show "$commit:app.json" |
        node -pe 'JSON.parse(require("fs").readFileSync(0)).expo.android.package')

    check_identity "$tools" "$package" "$apk" "$version"
    current=$(certificate "$tools" "$apk")
    printf 'Certificate SHA-256 %s\n' "$current"

    if [[ $previous != - ]]; then
        check_identity "$tools" "$package" "$prior_apk" "${previous#v}"
        prior=$(certificate "$tools" "$prior_apk")
        [[ $current == "$prior" ]] || die 'Signing certificate changed'
    fi
}

verify_checksums() {
    local digest=$1
    if [[ ! -f SHA256SUMS ]]; then
        [[ ! -e SHA256SUMS.asc ]] || die 'Recover the signed manifest first'
        printf '%s\n' "$digest" >SHA256SUMS
    fi
    printf '%s\n' "$digest" | cmp - SHA256SUMS || die 'Unexpected checksum manifest'
    sha256sum --strict -c SHA256SUMS

    if [[ -f SHA256SUMS.asc ]]; then
        gpg --status-fd=1 --verify SHA256SUMS.asc SHA256SUMS | check_signature
    else
        printf 'Checksum signature pending in %s\n' "$output"
    fi
}

verify_apk() {
    local previous=$1 prior_apk='' digest
    if [[ $previous != - ]]; then
        prior_apk="$root/dist/$previous/ip-checker-app-$previous.apk"
        check_previous_release "$previous" "$prior_apk"
    fi

    cd "$output"
    check_release_files
    digest=$(sha256sum -- "$apk")
    print_build_record "${digest%% *}" | cmp - BUILD_RECORD || die 'Build origin not confirmed'

    verify_identity_and_signing "$previous" "$prior_apk"
    verify_checksums "$digest"
}

root=$(git rev-parse --show-toplevel)
cd "$root"

case ${1:-help} in
    help | -h | --help) usage ;;
    inventory) inventory ;;
    check) check_main "${2:?Specify previous tag or -}" ;;
    check-tag)
        tag=${2:?Specify release tag}
        [[ $# == 2 || ($# == 3 && $3 == --local) ]] || die 'Expected check-tag TAG [--local]'
        verify_tag "${3:-}"
        ;;
    prepare | build | verify)
        tag=${2:?Specify release tag}
        verify_tag
        version=${tag#v}
        output="$root/dist/$tag"
        apk="ip-checker-app-$tag.apk"
        [[ ! -L dist && ! -L $output ]] || die 'Unexpected output symlink'

        case $1 in
            prepare) prepare ;;
            build) build "${3:?Specify checkout path}" ;;
            verify) verify_apk "${3:?Specify previous tag or -}" ;;
        esac
        ;;
    *)
        usage >&2
        exit 1
        ;;
esac

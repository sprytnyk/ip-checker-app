#!/usr/bin/env bash
set -euo pipefail
set -o noclobber
shopt -s nullglob dotglob

readonly release_fingerprint=6F2BA159E2EB5B08C4E217FAC00C0F0D647BD3C6
readonly package=dev.sprytnyk.ip
readonly repo=sprytnyk/ip-checker-app
readonly workflow=release.yml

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
  sign TAG                 Download the verified workflow APK and sign it locally
  verify TAG PREVIOUS      Verify the APK, signing certificate and checksums

Use vX.Y.Z tags and - for PREVIOUS only on the first release.
Signing requires gh with attestation support and a clean checkout at the pushed
tag. Set ANDROID_HOME for a custom SDK with aapt and apksigner. In dist/TAG
it preserves RELEASE_NOTES.md and refuses other existing files.
Set ANDROID_KEYSTORE to the absolute path of the existing release keystore.
Set ANDROID_KEY_ALIAS only if needed. Enter passwords at the apksigner prompts.
Push, tag creation, checksum signing and GitHub publication stay manual.
HELP
}

check_tag_format() {
    local number='(0|[1-9][0-9]*)'
    local pattern="^v${number}[.]${number}[.]${number}$"
    [[ $1 =~ $pattern ]] || die "Invalid tag $1. Expected vX.Y.Z without leading zeros."
}

check_signature() {
    awk -v key="$release_fingerprint" '
        $2 == "VALIDSIG" && $NF == key { valid++ }
        $2 ~ /^(BADSIG|ERRSIG|EXPSIG|EXPKEYSIG|REVKEYSIG)$/ { bad++ }
        END { exit !(valid == 1 && !bad) }
    ' || die 'Missing or invalid signature for the release key'
}

inventory() {
    local access dir
    access=$(gh repo view --json nameWithOwner,viewerPermission \
        --jq '[.nameWithOwner,.viewerPermission] | join(" ")')
    [[ $access =~ ^"$repo"\ (ADMIN|MAINTAIN|WRITE)$ ]] ||
        die 'Check repository and draft access'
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
        check_tag_format "$previous"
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
    local tag=$1 mode=${2:-} remote
    local ref="refs/tags/$tag"
    check_tag_format "$tag"
    tag_id=$(git rev-parse --verify "$ref")
    if [[ $mode != --local ]]; then
        remote=$(git ls-remote --refs origin "$ref")
        [[ $remote == "$tag_id"$'\t'"$ref" ]] || die "Tag $tag does not match origin"
    fi

    git verify-tag --raw "$tag_id" 2>&1 | check_signature
    git cat-file tag "$tag_id" | sed -n '3p' | grep -Fxq "tag $tag" || die 'Signed tag name mismatch'
    commit=$(git rev-parse --verify "$tag_id^{commit}")
    git verify-commit --raw "$commit" 2>&1 | check_signature
    printf '%s %s %s\n' "$tag" "$tag_id" "$commit"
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

installed_build_tools() {
    local dir
    for dir in "$1"/build-tools/*; do
        [[ ${dir##*/} =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || continue
        [[ -f $dir/aapt && -x $dir/aapt ]] || continue
        [[ -f $dir/apksigner && -x $dir/apksigner ]] || continue
        printf '%s\n' "$dir"
    done
}

build_tools() {
    local sdk=$1 latest
    latest=$(installed_build_tools "$sdk" | LC_ALL=C sort -V | tail -n 1) || return 1
    [[ -n $latest ]] || die "No stable Android build tools with aapt and apksigner in $sdk/build-tools"
    printf '%s\n' "$latest"
}

check_identity() {
    local tools=$1 file=$2 expected_version=$3 identity
    identity=$("$tools/aapt" dump badging "$file" | sed -n '1p')
    printf '%s\n' "$identity"
    [[ $identity == "package: name='$package' "* ]] || die "Expected package $package in $file"
    [[ " $identity " == *" versionName='$expected_version' "* ]] ||
        die "Expected version $expected_version in $file"
}

version_code() {
    local tools=$1 file=$2
    "$tools/aapt" dump badging "$file" | sed -n "1s/.*versionCode='\([0-9]*\)'.*/\1/p"
}

print_build_record() {
    printf 'tag_id=%s\ncommit=%s\nsha256=%s\n' "$tag_id" "$commit" "$1"
}

check_checkout() {
    local changes
    [[ $(git rev-parse HEAD) == "$commit" ]] || die "HEAD does not match $tag"
    [[ $(git rev-parse "refs/tags/$tag") == "$tag_id" ]] || die "Tag $tag changed since verification"
    changes=$(git status --porcelain --untracked-files=normal)
    [[ -z $changes ]] || die 'Release requires a clean working tree'
}

check_output() {
    local file
    for file in "$output"/*; do
        [[ $file == "$output/RELEASE_NOTES.md" && -f $file && ! -L $file ]] ||
            die "Unexpected file $file"
    done
}

sign_apk() {
    local tools=$1 unsigned=$2 destination=$3
    local -a alias_args=()
    if [[ -n ${ANDROID_KEY_ALIAS:-} ]]; then
        alias_args=(--ks-key-alias "$ANDROID_KEY_ALIAS")
    fi
    "$tools/apksigner" sign --ks "$ANDROID_KEYSTORE" "${alias_args[@]}" \
        --v4-signing-enabled false --out "$destination" "$unsigned"
}

download_apk() {
    local unsigned=$1 dir=${1%/*} run
    run=$(gh run list --repo "$repo" --workflow "$workflow" --event push --commit "$commit" \
        --json databaseId,headBranch,conclusion \
        --jq "first(.[] | select(.headBranch == \"$tag\")) | select(.conclusion == \"success\") | .databaseId")
    [[ $run =~ ^[0-9]+$ ]] || die "No successful $workflow run for $tag at $commit"
    printf 'Downloading https://github.com/%s/actions/runs/%s\n' "$repo" "$run"
    gh run download "$run" --repo "$repo" --name "unsigned-$tag" --dir "$dir"
    local files=("$dir"/*)
    [[ ${#files[@]} == 1 && -f $unsigned && ! -L $unsigned ]] || die 'Expected one unsigned APK'
    gh attestation verify "$unsigned" --repo "$repo" --deny-self-hosted-runners \
        --signer-workflow "$repo/.github/workflows/$workflow" \
        --source-ref "refs/tags/$tag" --source-digest "$commit"
}

sign_release() (
    local sdk tools digest major minor patch code dir unsigned

    check_checkout
    IFS=. read -r major minor patch <<<"$version"
    code=$((major * 1000000 + minor * 1000 + patch))
    [[ ${ANDROID_KEYSTORE:?Set the path to the release keystore} == /* ]] ||
        die 'Expected absolute keystore path'
    check_output

    sdk=$(android_sdk)
    tools=$(build_tools "$sdk")
    dir=$(mktemp -d /tmp/ip-checker-release.XXXXXXXX)
    trap 'rm -rf -- "$dir"' EXIT
    unsigned="$dir/app-release-unsigned.apk"
    download_apk "$unsigned"

    check_checkout
    check_identity "$tools" "$unsigned" "$version"
    [[ $(version_code "$tools" "$unsigned") == "$code" ]] || die 'Version code mismatch'
    sign_apk "$tools" "$unsigned" "$dir/$apk"
    ANDROID_HOME="$sdk" bash scripts/inspect.sh "$dir/$apk"
    check_output
    mkdir -p "$output"
    cat "$dir/$apk" >"$output/$apk"
    cd "$output"
    digest=$(sha256sum -- "$apk")
    print_build_record "${digest%% *}" >BUILD_RECORD
)

check_previous_release() {
    local previous=$1 prior_apk=$2
    check_tag_format "$previous"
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

certificate_digests() {
    local tools=$1 file=$2
    "$tools/apksigner" verify --print-certs "$file" |
        awk '
            /certificate SHA-256 digest:/ && length($NF) == 64 { print $NF; found++ }
            END { exit !found }
        ' |
        sort -u
}

verify_identity_and_signing() {
    local previous=$1 prior_apk=$2 sdk tools
    local current_cert prior_cert current_code prior_code
    sdk=$(android_sdk)
    tools=$(build_tools "$sdk")
    check_identity "$tools" "$apk" "$version"
    current_cert=$(certificate_digests "$tools" "$apk") || die "Cannot verify certificate for $apk"
    printf 'Certificate SHA-256 %s\n' "$current_cert"

    if [[ $previous == - ]]; then
        return
    fi

    check_identity "$tools" "$prior_apk" "${previous#v}"
    current_code=$(version_code "$tools" "$apk")
    prior_code=$(version_code "$tools" "$prior_apk")
    [[ $current_code -gt $prior_code ]] || die "Version code did not increase from $prior_code to $current_code"
    prior_cert=$(certificate_digests "$tools" "$prior_apk") || die "Cannot verify certificate for $prior_apk"
    [[ $current_cert == "$prior_cert" ]] || die 'Signing certificate changed'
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

verify_apk() (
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
)

root=$(git rev-parse --show-toplevel)
cd "$root"

case ${1:-help} in
    help | -h | --help) usage ;;
    inventory) inventory ;;
    check) check_main "${2:?Specify previous tag or -}" ;;
    check-tag)
        [[ $# == 2 || ($# == 3 && $3 == --local) ]] || die 'Expected check-tag TAG [--local]'
        verify_tag "${2:?Specify release tag}" "${3:-}"
        ;;
    sign | verify)
        [[ $1 == sign && $# == 2 || $1 == verify && $# == 3 ]] ||
            die 'Expected sign TAG or verify TAG PREVIOUS_TAG'
        tag=${2:?Specify release tag}
        verify_tag "$tag"
        version=${tag#v}
        output="$root/dist/$tag"
        apk="ip-checker-app-$tag.apk"
        [[ ! -L dist && ! -L $output ]] || die 'Unexpected output symlink'

        if [[ $1 == sign ]]; then
            sign_release
        else
            verify_apk "${3:?Specify previous tag or -}"
        fi
        ;;
    *)
        usage >&2
        exit 1
        ;;
esac

# What's My IP

![AI-assisted](https://img.shields.io/badge/AI-assisted-orange)

Check your public IPv4 and IPv6 addresses and see which DNS resolvers your phone uses.
Look up any IP address to see its country, city and network. Tap an address to copy it.

The DNS test checks whether your resolvers are on the same network as you.
A match doesn't prove that DNS queries follow the same route as your other traffic.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/home-dark.png">
    <img src="docs/screenshots/home-light.png" width="300" alt="Example IP addresses and DNS results">
  </picture>
</p>

## Install

[Download the latest APK](https://github.com/sprytnyk/ip-checker-app/releases/latest)
and open it on a phone running Android 7.0 or later.

## Privacy

The app sends IP lookups to [ip.sprytnyk.dev](https://ip.sprytnyk.dev).
The [backend](https://github.com/sprytnyk/ip) looks up locations in its own copy of
MaxMind GeoLite2. The DNS test asks your phone to resolve random names under
`dns.ip.sprytnyk.dev`.

Your lookup history stays on your phone. You can clear it at any time.
The app has no ads, analytics or crash reporting.

## Develop

The app uses Kotlin, Jetpack Compose and Material 3. On Linux, install GNU Make,
pre-commit, JDK 17, Android SDK Platform 37, Build Tools 37.0.0 and platform-tools.
Set `ANDROID_HOME` to the SDK directory and add `$ANDROID_HOME/platform-tools` to your `PATH`.

Run `make setup` once per checkout to install the Git hook. The Gradle wrapper
downloads Gradle and the app's dependencies on the first build.

| Command | What it does |
| --- | --- |
| `make run` | Build, install and launch the debug app on a connected device |
| `make debug` | Build the debug APK without installing it |
| `make sample` | Build the offline demo with example data |
| `make build` | Build and inspect an optimized preview APK |

APKs go under `app/build/outputs/apk/`. If you have several devices connected,
run `adb devices` and use the serial number in `make run ANDROID_SERIAL=SERIAL`.

The debug build uses the live API. Android won't install it over the GitHub version
because the signatures differ. Uninstalling clears your history and settings.
You can install the offline demo alongside either version.

## Checks

`make check` compiles the debug app and runs unit tests and Android lint.
Use `make test` or `make lint` to run either one separately. The Git hook runs
`make check` and checks staged changes for whitespace errors.

## Releases

Pushing a `vX.Y.Z` tag starts [Build unsigned APK](.github/workflows/release.yml).
GitHub Actions runs lint and unit tests, builds the optimized APK and records
which workflow, tag and commit produced it.

After the run succeeds, the owner runs `make release TAG=vX.Y.Z` from a clean
checkout at the signed tag. The script uses GitHub CLI to download the APK
and verify its origin before signing it locally. Keep the keystore and
passwords on the owner's machine. Follow the [release procedure](.agents/skills/release/SKILL.md)
to verify the signed APK, sign the checksums and publish the release.

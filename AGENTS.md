# What's My IP

This is a native Android app built with Kotlin, Jetpack Compose and Material 3.
Use the Gradle wrapper, JDK 17 and Android SDK Platform 37.

Keep the UI, lookup rules and Android data access separate. Pass dependencies
through constructors.

Preserve `dev.sprytnyk.ip`, the existing SQLite file and keys, the backend
contract and the six system DNS lookups. Keep lookups private. Use example
addresses for tests and screenshots.

Run `make setup` once per checkout to install the Git hook with the system-wide
`pre-commit` command. Run `make check` before finishing changes. For packaging
changes, run `make build` to build and inspect the optimized preview.

Use the [release procedure](.agents/skills/release/SKILL.md) for a requested
release. Never commit keystores, passwords, generated APKs or local SDK paths.
Keep signing credentials under the owner's control.

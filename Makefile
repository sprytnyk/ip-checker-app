.PHONY: all setup run build debug sample clean check lint test screens release verify

GRADLE ?= ./gradlew
VERSION_ARG = $(if $(VERSION),-PversionName="$$VERSION")

all: check

screens: export CAPTURE_VERSION ?= $(shell git describe --tags --match 'v[0-9]*' --abbrev=0 2>/dev/null || echo v0.0.0)

setup:
	pre-commit install

run: debug
	adb install -r app/build/outputs/apk/debug/app-debug.apk
	adb shell am start -W -n dev.sprytnyk.ip/.MainActivity

build:
	$(GRADLE) :app:assembleRelease -Ppreview=true $(VERSION_ARG)
	bash scripts/inspect.sh app/build/outputs/apk/release/app-release.apk

debug:
	$(GRADLE) :app:assembleDebug $(VERSION_ARG)

sample:
	$(GRADLE) :app:assembleSample $(VERSION_ARG)

clean:
	$(GRADLE) clean

check:
	$(GRADLE) :app:compileDebugKotlin :app:testDebugUnitTest :app:lint

lint:
	$(GRADLE) :app:lint

test:
	$(GRADLE) :app:testDebugUnitTest

screens:
	bash scripts/screenshots.sh "$$CAPTURE_VERSION"

release:
	bash scripts/release.sh build "$${TAG:?Set TAG}"

verify:
	bash scripts/release.sh verify "$${TAG:?Set TAG}" "$${PREVIOUS_TAG:?Set PREVIOUS_TAG}"

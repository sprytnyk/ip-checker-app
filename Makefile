.PHONY: all setup run debug sample clean check lint test

GRADLE ?= ./gradlew

all: check

debug sample: export VERSION ?= $(patsubst v%,%,$(shell git describe --tags --match 'v[0-9]*' --always --dirty 2>/dev/null || echo 0.0.0))

setup:
	pre-commit install

run: debug
	adb install -r app/build/outputs/apk/debug/app-debug.apk
	adb shell am start -W -n dev.sprytnyk.ip/.MainActivity

debug:
	$(GRADLE) :app:assembleDebug -PversionName="$$VERSION"

sample:
	$(GRADLE) :app:assembleSample -PversionName="$$VERSION"

clean:
	$(GRADLE) clean

check:
	$(GRADLE) :app:compileDebugKotlin :app:testDebugUnitTest :app:lint

lint:
	$(GRADLE) :app:lint

test:
	$(GRADLE) :app:testDebugUnitTest

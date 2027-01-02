plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

val appVersion = providers.gradleProperty("versionName").orElse(
    providers.exec {
        workingDir(rootDir)
        commandLine("git", "describe", "--tags", "--match", "v[0-9]*", "--always", "--dirty")
        isIgnoreExitValue = true
    }.standardOutput.asText.map { it.trim().removePrefix("v").ifEmpty { "0.0.0" } }
).get()

fun androidVersionCode(version: String): Int {
    val match = Regex("""(\d+)\.(\d+)\.(\d+)""").matchEntire(version.substringBefore('-')) ?: return 1
    val (major, minor, patch) = match.groupValues.drop(1).map(String::toInt)
    require(major <= 2100 && minor < 1000 && patch < 1000) { "Version out of range: $version" }
    val code = major * 1_000_000 + minor * 1000 + patch
    require(code <= 2_100_000_000) { "Android version code too large: $code" }
    return code.coerceAtLeast(1)
}

android {
    namespace = "dev.sprytnyk.ip"
    compileSdk = 37
    defaultConfig {
        applicationId = "dev.sprytnyk.ip"
        minSdk = 24
        targetSdk = 36
        versionCode = androidVersionCode(appVersion)
        versionName = appVersion
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    sourceSets {
        getByName("debug").kotlin.directories.add("src/live/kotlin")
        getByName("release").kotlin.directories.add("src/live/kotlin")
    }
    buildTypes {
        create("sample") {
            initWith(getByName("debug"))
            matchingFallbacks += "debug"
            applicationIdSuffix = ".sample"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            if (providers.gradleProperty("preview").orNull == "true") {
                signingConfig = signingConfigs.getByName("debug")
            }
        }
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517")
    implementation("androidx.core:core-ktx:1.18.0")
    constraints {
        implementation("androidx.autofill:autofill:1.3.0")
        implementation("androidx.window:window:1.5.1")
    }
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.material3:material3:1.5.0-beta01")
    implementation("androidx.compose.foundation:foundation:1.12.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel:2.10.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
}

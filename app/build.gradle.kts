plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "dev.sprytnyk.ip"
    compileSdk = 37
    defaultConfig {
        applicationId = "dev.sprytnyk.ip"
        minSdk = 24
        targetSdk = 36
        versionCode = providers.gradleProperty("versionCode").orNull?.toInt() ?: 7
        versionName = providers.gradleProperty("versionName").orNull ?: "0.0.0"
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

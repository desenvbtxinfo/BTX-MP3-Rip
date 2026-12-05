plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.btx.mp3rip"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.btx.mp3rip"
        minSdk = 29
        manifestPlaceholders["appName"] = "BTX MP3 Rip"
        targetSdk = 35
        versionCode = 2
        versionName = "1.1"
        buildConfigField("int", "LIMITE_DOWNLOADS", "0") // 0 = sem limite
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        create("teste") {
            initWith(getByName("debug"))
            manifestPlaceholders["appName"] = "BTX MP3 Rip Teste"
            applicationIdSuffix = ".teste"
            versionNameSuffix = "-teste"
            buildConfigField("int", "LIMITE_DOWNLOADS", "10")
            matchingFallbacks += "debug"
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    packaging { jniLibs { useLegacyPackaging = true } }
}
dependencies {
    val ytdl = "0.18.1"
    implementation("io.github.junkfood02.youtubedl-android:library:$ytdl")
    implementation("io.github.junkfood02.youtubedl-android:ffmpeg:$ytdl")
}

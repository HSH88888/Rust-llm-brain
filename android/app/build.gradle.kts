plugins {
    id("com.android.application")
}

android {
    namespace = "com.hsh88888.rustbrain"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.hsh88888.rustbrain"
        minSdk = 26
        targetSdk = 36
        // CI 가 -PbuildNumber=<실행 번호> 를 넘기면 빌드마다 버전 코드가 올라가 덮어 설치된다.
        versionCode = 1 + ((project.findProperty("buildNumber") as String?)?.toIntOrNull() ?: 0)
        versionName = "0.2.0"
        ndk {
            abiFilters += listOf("arm64-v8a")
        }
    }

    sourceSets["main"].jniLibs.srcDirs("src/main/jniLibs")

    signingConfigs {
        // 저장소에 들어 있는 고정 키 — 어디서 빌드해도 서명이 같아 덮어 설치된다.
        // (개인용 앱이라 공개 저장소에 두었다. 스토어 배포용으로는 쓰지 말 것.)
        create("brain") {
            storeFile = rootProject.file("keystore/rustbrain.jks")
            storePassword = "rustbrainclass"
            keyAlias = "rustbrain"
            keyPassword = "rustbrainclass"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.getByName("brain")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }

    packaging {
        resources.excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
}

// 표준 Java View 만 쓰므로 kotlin-stdlib 을 빼서 APK 를 줄인다.
configurations.configureEach {
    exclude(group = "org.jetbrains.kotlin", module = "kotlin-stdlib")
    exclude(group = "org.jetbrains.kotlin", module = "kotlin-stdlib-jdk8")
    exclude(group = "org.jetbrains.kotlin", module = "kotlin-stdlib-jdk7")
}

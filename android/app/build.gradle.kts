plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val crewLifeUrl: String = (project.findProperty("CREWLIFE_URL") as String?)
    ?.trim()
    ?.takeIf { it.startsWith("https://") }
    ?: "https://crew-life.vercel.app"

android {
    namespace = "com.crewlife.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.crewlife.app"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "CREWLIFE_URL", "\"$crewLifeUrl\"")
        manifestPlaceholders["crewLifeHost"] = java.net.URI(crewLifeUrl).host ?: "crew-life.vercel.app"
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            isDebuggable = true
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.browser:browser:1.8.0")
}

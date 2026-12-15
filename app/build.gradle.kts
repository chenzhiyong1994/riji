plugins { id("com.android.application") }
android {
 namespace = "local.jilian.app"
 compileSdk = 36
 defaultConfig { applicationId = "local.jilian.app"; minSdk = 26; targetSdk = 36; versionCode = 12; versionName = "2.0.0" }
 buildTypes { release { isMinifyEnabled = false } }
 compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}

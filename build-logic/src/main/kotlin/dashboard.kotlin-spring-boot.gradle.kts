import org.springframework.boot.gradle.plugin.SpringBootPlugin
import org.springframework.boot.gradle.tasks.run.BootRun

plugins {
    id("org.jetbrains.kotlin.jvm")
    id("org.jetbrains.kotlin.plugin.spring")
    id("org.springframework.boot")
}

group = "io.github.boarnasia.dashboard"

kotlin {
    jvmToolchain(25)
    compilerOptions {
        freeCompilerArgs.add("-Xannotation-default-target=param-property")
    }
}

val libs = the<VersionCatalogsExtension>().named("libs")

dependencies {
    implementation(platform(SpringBootPlugin.BOM_COORDINATES))
    implementation(libs.findLibrary("kotlin-reflect").get())
    testImplementation(libs.findLibrary("kotest-assertions").get())
    testRuntimeOnly(libs.findLibrary("junit-platform-launcher").get())
}

// sqlite-jdbc がネイティブライブラリを読み込むため。指定しないと JDK 25 が毎回警告を出す
val nativeAccess = "--enable-native-access=ALL-UNNAMED"

tasks.withType<Test>().configureEach {
    useJUnitPlatform()
    jvmArgs(nativeAccess)
}

// .env と、そこに書く相対パスの基準をリポジトリの根の 1 か所にするため
tasks.named<BootRun>("bootRun") {
    workingDir = rootDir
    jvmArgs(nativeAccess)
}

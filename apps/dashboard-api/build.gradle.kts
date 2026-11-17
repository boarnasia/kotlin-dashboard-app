plugins {
    id("dashboard.kotlin-spring-boot")
}

dependencies {
    implementation(libs.spring.boot.starter.webmvc)
    implementation(libs.jackson.module.kotlin)
    implementation(libs.sqlite.jdbc)
    testImplementation(libs.spring.boot.starter.webmvc.test)
}

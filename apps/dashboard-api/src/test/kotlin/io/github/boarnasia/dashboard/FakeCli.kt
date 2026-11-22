package io.github.boarnasia.dashboard

import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.attribute.PosixFilePermissions

/** 本物の core-cli の代わりに、受け取った引数と環境を書き残し、決めた出力と終了コードで終わるシェルスクリプト。 */
object FakeCli {
    fun write(dir: Path, stdout: String, exitCode: Int = 0, stderr: String = "", extra: String = ""): Path {
        val script = dir.resolve("core-cli")
        val quotedOut = stdout.replace("'", "'\"'\"'")
        val quotedErr = stderr.replace("'", "'\"'\"'")
        Files.writeString(script, """
            |#!/bin/sh
            |for a in "$@"; do printf '%s\n' "${'$'}a"; done > '${dir.resolve("args.txt")}'
            |printf '%s\n%s\n%s\n' "${'$'}CORE_DB_PATH" "${'$'}CORE_APP_ID" "${'$'}PWD" > '${dir.resolve("env.txt")}'
            |printf '%s\n' "${'$'}*" >> '${dir.resolve("calls.txt")}'
            |$extra
            |printf '%s' '$quotedOut'
            |printf '%s' '$quotedErr' >&2
            |exit $exitCode
            |""".trimMargin())
        Files.setPosixFilePermissions(script, PosixFilePermissions.fromString("rwxr-xr-x"))
        return script
    }

    fun args(dir: Path): List<String> = Files.readAllLines(dir.resolve("args.txt"))
    fun env(dir: Path): List<String> = Files.readAllLines(dir.resolve("env.txt"))
    fun ran(dir: Path): Boolean = Files.exists(dir.resolve("args.txt"))
    fun calls(dir: Path): List<String> = dir.resolve("calls.txt").let { if (Files.exists(it)) Files.readAllLines(it) else emptyList() }

    fun ok(command: String, data: String = "{}") = """{"contractVersion":1,"ok":true,"command":"$command","data":$data}"""
    fun fail(command: String, code: String) = """{"contractVersion":1,"ok":false,"command":"$command","error":{"code":"$code","message":"失敗"}}"""
}

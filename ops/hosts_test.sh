#!/bin/sh
# ops/hosts.sh のテスト。/etc/hosts には触れず、一時ファイルを HOSTS_FILE に渡す。実行: sh ops/hosts_test.sh
set -u

DIR=$(cd "$(dirname "${0}")" && pwd)
SCRIPT="${DIR}/hosts.sh"
WORK=$(mktemp -d)
trap 'chmod -R u+w "${WORK}"; rm -rf "${WORK}"' EXIT

PASS=0
FAIL=0

ok() { PASS=$((PASS + 1)); echo "ok   ${1}"; }
ng() { FAIL=$((FAIL + 1)); echo "NG   ${1}"; }

check() {
	if [ "${2}" = "${3}" ]; then ok "${1}"; else ng "${1}（期待: ${3}、実際: ${2}）"; fi
}

# 期待する区間を Caddyfile の一覧から作る（hosts.sh の --list とは別に、Caddyfile を直接読む）
expected_section() {
	echo "# BEGIN kotlin-local"
	echo "# ops/hosts.sh が書く。手で直さない（kotlin-dashboard-app）"
	grep -E '^[a-z0-9.-]+\.yamashita109\.com \{$' "${DIR}/Caddyfile" | sed 's/ {$//; s/^/127.0.0.1 /'
	echo "# END kotlin-local"
}

base_lines() {
	printf '##\n# Host Database\n##\n127.0.0.1\tlocalhost\n255.255.255.255\tbroadcasthost\n::1             localhost\n'
}

run() {
	# 終了コードを RC に、出力を OUT に入れる
	OUT=$(HOSTS_FILE="${1}" sh "${SCRIPT}" ${2:-} 2>&1)
	RC=$?
}

backups() { ls "${1}".kotlin-local.*.bak 2>/dev/null | wc -l | tr -d ' '; }

# --- 一覧 ---
LIST=$(sh "${SCRIPT}" --list)
check "一覧は 16 個" "$(echo "${LIST}" | wc -l | tr -d ' ')" "16"
check "一覧の最初は mypage の slot 1" "$(echo "${LIST}" | head -1)" "local1.kotlin-mypage.yamashita109.com"
check "一覧の最後は Mailpit" "$(echo "${LIST}" | tail -1)" "mail.kotlin-dashboard.yamashita109.com"

# --- 区間が無い ---
F="${WORK}/none"
base_lines > "${F}"
run "${F}"
check "区間が無い: 0 で終わる" "${RC}" "0"
check "区間が無い: 元の行が残り、最後に区間が足される" "$(cat "${F}")" "$(base_lines; echo; expected_section)"
check "区間が無い: バックアップが 1 つ" "$(backups "${F}")" "1"
check "区間が無い: バックアップは書く前の中身" "$(cat "${F}".kotlin-local.*.bak)" "$(base_lines)"

# --- 2 回目 ---
BEFORE=$(cat "${F}")
run "${F}"
check "2 回目: 0 で終わる" "${RC}" "0"
case "${OUT}" in *変わりなし*) ok "2 回目: 変わりなしと出る" ;; *) ng "2 回目: 変わりなしと出る（${OUT}）" ;; esac
check "2 回目: ファイルは変わらない" "$(cat "${F}")" "${BEFORE}"
check "2 回目: バックアップは増えない" "$(backups "${F}")" "1"

# --- --check（合っている） ---
run "${F}" --check
check "--check（合う）: 0 で終わる" "${RC}" "0"
check "--check（合う）: ファイルは変わらない" "$(cat "${F}")" "${BEFORE}"

# --- 古い区間 ---
F="${WORK}/old"
{ base_lines; echo "# BEGIN kotlin-local"; echo "127.0.0.1 local1.kotlin-old.yamashita109.com"; echo "# END kotlin-local"; echo "10.0.0.1 after.example.com"; } > "${F}"
run "${F}" --check
check "--check（古い区間）: 1 で終わる" "${RC}" "1"
check "--check（古い区間）: バックアップを作らない" "$(backups "${F}")" "0"
run "${F}"
check "古い区間: 0 で終わる" "${RC}" "0"
check "古い区間: 区間の中だけが新しくなり、前後は残る" "$(cat "${F}")" "$(base_lines; expected_section; echo "10.0.0.1 after.example.com")"

# --- 区間の外に、手で足した見出しと 16 行がある ---
F="${WORK}/manual"
{ base_lines; echo "# Kotlin 試作（ADR 0007）"; sh "${SCRIPT}" --list | sed 's/^/127.0.0.1 /'; echo "127.0.0.1 local9.kotlin-mypage.yamashita109.com"; } > "${F}"
run "${F}" --check
check "--check（区間の外の行）: 1 で終わる" "${RC}" "1"
run "${F}"
check "区間の外の行: 0 で終わる" "${RC}" "0"
case "${OUT}" in *"区間に移す行"*local1.kotlin-mypage.yamashita109.com*mail.kotlin-dashboard.yamashita109.com*) ok "区間の外の行: 移す行が出る" ;; *) ng "区間の外の行: 移す行が出る（${OUT}）" ;; esac
case "${OUT}" in *警告*local9.kotlin-mypage.yamashita109.com*) ok "区間の外の行: 一覧に無い kotlin- の行に警告が出る" ;; *) ng "区間の外の行: 警告（${OUT}）" ;; esac
check "区間の外の行: 見出しと 16 行が消え、区間に入り、ほかの行は残る" "$(cat "${F}")" "$(base_lines; echo "127.0.0.1 local9.kotlin-mypage.yamashita109.com"; echo; expected_section)"
run "${F}" --check
check "区間の外の行: 書いた後の --check は 0" "${RC}" "0"

# --- 壊れた区間 ---
broken() {
	F="${WORK}/broken-${1}"
	{ base_lines; printf "${2}"; } > "${F}"
	BEFORE=$(cat "${F}")
	run "${F}"
	check "壊れた区間（${1}）: 2 で終わる" "${RC}" "2"
	check "壊れた区間（${1}）: ファイルは変わらない" "$(cat "${F}")" "${BEFORE}"
	check "壊れた区間（${1}）: バックアップを作らない" "$(backups "${F}")" "0"
	case "${OUT}" in *"${3}"*) ok "壊れた区間（${1}）: 行の番号が出る" ;; *) ng "壊れた区間（${1}）: 行の番号（${OUT}）" ;; esac
	run "${F}" --check
	check "壊れた区間（${1}）: --check も 2" "${RC}" "2"
}
broken "BEGIN が 2 つ" '# BEGIN kotlin-local\n# END kotlin-local\n# BEGIN kotlin-local\n# END kotlin-local\n' "9 行"
broken "END が無い" '# BEGIN kotlin-local\n127.0.0.1 a.example.com\n' "7 行"
broken "END が先" '# END kotlin-local\n# BEGIN kotlin-local\n' "7 行"
broken "BEGIN が無い" '127.0.0.1 a.example.com\n# END kotlin-local\n' "8 行"

# --- 書けない ---
F="${WORK}/readonly"
base_lines > "${F}"
chmod 444 "${F}"
if [ -w "${F}" ]; then
	echo "skip 書けない: root で動いているので確かめられない"
else
	BEFORE=$(cat "${F}")
	run "${F}"
	check "書けない: 1 で終わる" "${RC}" "1"
	case "${OUT}" in *"sudo ops/hosts.sh"*) ok "書けない: sudo を促す" ;; *) ng "書けない: sudo を促す（${OUT}）" ;; esac
	check "書けない: ファイルは変わらない" "$(cat "${F}")" "${BEFORE}"
fi

# --- 持ち主と権限を保つ ---
F="${WORK}/mode"
base_lines > "${F}"
chmod 640 "${F}"
run "${F}"
check "権限を保つ" "$(stat -f '%Lp' "${F}")" "640"

echo
echo "通った: ${PASS}、落ちた: ${FAIL}"
[ "${FAIL}" -eq 0 ]

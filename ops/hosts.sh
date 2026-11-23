#!/bin/sh
# /etc/hosts の「# BEGIN kotlin-local」〜「# END kotlin-local」の区間を、ops/Caddyfile のホスト名で書き直す
#   sudo ops/hosts.sh          書き直す（同じなら書かない）
#   ops/hosts.sh --check       合うかだけを見る（合えば 0、違えば 1）
#   ops/hosts.sh --list        Caddyfile から拾ったホスト名を出す
# 区間の印が壊れていたら、何も書かずに 2 で終わる。HOSTS_FILE で /etc/hosts の代わりのファイルを指せる（テストのため）
set -u

# sudo で PATH が変わっても macOS の標準の道具を使うため
PATH=/usr/bin:/bin:/usr/sbin:/sbin
export PATH

DIR=$(cd "$(dirname "$0")" && pwd)
CADDYFILE="${DIR}/Caddyfile"
HOSTS_FILE="${HOSTS_FILE:-/etc/hosts}"
BEGIN_MARK="# BEGIN kotlin-local"
END_MARK="# END kotlin-local"
# 前の README の手順で手で足した見出し。区間に移すときに一緒に消す
OLD_HEADING="# Kotlin 試作（ADR 0007）"

MODE=write
case "${1:-}" in
	"") ;;
	--check) MODE=check ;;
	--list) MODE=list ;;
	*)
		echo "使い方: sudo ops/hosts.sh | ops/hosts.sh --check | ops/hosts.sh --list" >&2
		exit 64
		;;
esac

list_hosts() {
	grep -E '^[a-z0-9.-]+\.yamashita109\.com \{$' "${CADDYFILE}" | sed 's/ {$//'
}

if [ "${MODE}" = list ]; then
	list_hosts
	exit 0
fi

if [ ! -r "${HOSTS_FILE}" ]; then
	echo "${HOSTS_FILE} を読めません" >&2
	exit 1
fi

WORK=$(mktemp -d)
trap 'rm -rf "${WORK}"' EXIT
list_hosts > "${WORK}/list"
if [ ! -s "${WORK}/list" ]; then
	echo "${CADDYFILE} からホスト名を拾えませんでした" >&2
	exit 1
fi

# 区間の印を確かめる。直し方は推測しない
awk -v b="${BEGIN_MARK}" -v e="${END_MARK}" '
	$0 == b { nb++; if (nb == 1) bl = NR; else { printf "%d 行目: %s が 2 つ目です\n", NR, b; bad = 1; exit } }
	$0 == e { ne++; if (nb == 0) { printf "%d 行目: %s の前に %s がありません\n", NR, e, b; bad = 1; exit }
	          if (ne > 1) { printf "%d 行目: %s が 2 つ目です\n", NR, e; bad = 1; exit } }
	END { if (bad) exit 1; if (nb == 1 && ne == 0) { printf "%d 行目: %s に対応する %s がありません\n", bl, b, e; exit 1 } }
' "${HOSTS_FILE}" > "${WORK}/broken"
if [ -s "${WORK}/broken" ]; then
	echo "${HOSTS_FILE} の kotlin-local の区間が壊れているので、何も書きません:" >&2
	cat "${WORK}/broken" >&2
	echo "区間を手で直してから、もう一度実行してください" >&2
	exit 2
fi

{
	echo "${BEGIN_MARK}"
	echo "# ops/hosts.sh が書く。手で直さない（kotlin-dashboard-app）"
	sed 's/^/127.0.0.1 /' "${WORK}/list"
	echo "${END_MARK}"
} > "${WORK}/section"

# 区間の外で、一覧のホスト名だけを 127.0.0.1 に向ける行は区間に移し、一覧に無い kotlin- の行は残して警告する
awk -v b="${BEGIN_MARK}" -v e="${END_MARK}" -v heading="${OLD_HEADING}" \
	-v list="${WORK}/list" -v section="${WORK}/section" \
	-v moved="${WORK}/moved" -v warned="${WORK}/warned" '
	BEGIN {
		while ((getline h < list) > 0) known[h] = 1
		while ((getline s < section) > 0) sec = sec s "\n"
	}
	$0 == b { inside = 1; printf "%s", sec; found = 1; next }
	$0 == e { inside = 0; next }
	inside { next }
	$0 == heading { print > moved; next }
	{
		body = $0
		sub(/#.*/, "", body)
		n = split(body, f, " ")
		all = (n >= 2 && f[1] == "127.0.0.1")
		for (i = 2; i <= n; i++) if (!(f[i] in known)) all = 0
		if (all) { print > moved; next }
		if ($0 ~ /kotlin-/) print > warned
		print
		last = $0
	}
	END {
		if (!found) {
			if (NR > 0 && last != "") print ""
			printf "%s", sec
		}
	}
' "${HOSTS_FILE}" > "${WORK}/new"

if [ -s "${WORK}/moved" ]; then
	echo "区間に移す行（区間の外から消します）:"
	sed 's/^/  /' "${WORK}/moved"
fi
if [ -s "${WORK}/warned" ]; then
	echo "警告: 区間の外に、一覧に無い kotlin- の行があります（そのまま残します）:"
	sed 's/^/  /' "${WORK}/warned"
fi

if cmp -s "${HOSTS_FILE}" "${WORK}/new"; then
	if [ "${MODE}" = check ]; then
		echo "合っています（${HOSTS_FILE}）"
	else
		echo "変わりなし（${HOSTS_FILE}）"
	fi
	exit 0
fi

if [ "${MODE}" = check ]; then
	echo "合っていません。sudo ops/hosts.sh で書き直すと、次のように変わります:"
	diff -u "${HOSTS_FILE}" "${WORK}/new"
	exit 1
fi

if [ ! -w "${HOSTS_FILE}" ]; then
	echo "${HOSTS_FILE} を書けません。sudo ops/hosts.sh で実行してください" >&2
	exit 1
fi

BACKUP="${HOSTS_FILE}.kotlin-local.$(date +%Y%m%d-%H%M%S).bak"
cp -p "${HOSTS_FILE}" "${BACKUP}" || exit 1
# mv で置き換えると持ち主と権限が変わるので、中身だけを流し込む
cat "${WORK}/new" > "${HOSTS_FILE}" || {
	echo "書き込みに失敗しました。元の中身は ${BACKUP} にあります" >&2
	exit 1
}
echo "書き直しました（${HOSTS_FILE}。元の中身は ${BACKUP}）"

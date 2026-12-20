import { useEffect, useState } from 'react'
import { Logo } from './components'
import { labels } from './slotStatus'
import './tabs/SlotsTab.css'

const chapters = [
  ['操作の範囲', [
    ['スロット', '同じ LOCAL_SLOT を使う作業ディレクトリ（worktree）のまとまりです。まず slot 番号とブランチを確認します。'],
    ['API・Web', 'アプリの行で、操作するサービスのポート番号を確認します。「起動」「停止」はそのサービスだけに作用します。丸い矢印で停止してから起動し直します。'],
    ['アプリ全体', '「まとめて起動」「まとめて停止」で同じ行の API と Web を操作します。片方だけ動いているときは「残りを起動」で止まっている側だけを起動します。「再起動」は両方を起動し直します。'],
    ['一括操作', 'スロットの見出しの「一括起動」「一括停止」は、そのスロットの mypage と admin の API・Web が対象です。稼働数の分母はこの4つです。ほかのスロットには影響しません。'],
    ['dashboard', '管理画面自身は状態の表示のみです。止めると画面ごと消えるので、一括停止の対象にも含まれません。'],
    ['起動するコマンド', '各リポジトリの README と同じ固定のコマンドです。API は ./gradlew bootRun（mypage は :apps:mypage-api:bootRun）、Web は apps/<アプリ>-web で npm run dev を実行します。画面から任意のコマンドは実行できません。'],
    ['外で起動したもの', '端末などで dashboard の外から起動したプロセスは「dashboard の外で起動」と出ます。停止・再起動はしないので、起動した端末で止めてください。'],
    ['dashboard を止めたとき', 'dashboard が起動したプロセスは、dashboard の API を止めると一緒に止まります。'],
    ['操作できないとき', '同じ slot に同じアプリの worktree が2つあるとき、worktree のディレクトリが無いとき、LOCAL_SLOT が不正なときは、どれを動かすか決められないので操作できません。表示される警告を直してから「今すぐ確かめる」を押します。'],
  ]],
  ['状態と対処方法', [
    ['停止中', '利用するサービスの「起動」を押します。'],
    ['起動処理中', 'ポートの待ち受けが始まるまで待ちます。API は初回のビルドで数分かかることがあります。処理中は同じ対象への操作が無効になります。'],
    ['稼働中', 'ポートが待ち受けています。Web が稼働中なら「開く」でリンク先を確認できます。'],
    ['一部稼働', 'API と Web の片方だけが動いています。「残りを起動」で、動いている側を止めずにもう片方を起動できます。'],
    ['起動失敗', '待ち受けが始まる前にプロセスが終わったか、時間内に待ち受けが始まりませんでした。「ログを見る」で原因（ポートの競合やビルドの失敗など）を確認し、直してから「再試行」を押します。'],
    ['停止処理中', 'プロセスとその子のプロセスを止めています。再起動の場合は、このあと自動で起動処理に進みます。'],
  ]],
  ['結果とログ', [
    ['操作の結果', '失敗や、外で起動したので止めなかったなどの結果は、スロットの見出しの下に出ます。送信できなかったときは状態を元に戻し、受け付けたあとに読めなくなったときは状態を読み直します。'],
    ['ログを見る', 'dashboard が起動したサービスの、直近の起動の出力を表示します。パスワード・トークン・メールアドレス・ホームのパスは伏せて表示します。dashboard を起動し直すとログは消えます。'],
  ]],
  ['リンクとコピー', [
    ['開く・DB を見る', '「開く」はアプリの Web を別タブで開き、「DB を見る」はそのアプリの DB を DB の画面で開きます。'],
    ['リンクのアイコン', 'そのアプリの Web の URL をコピーします。'],
    ['コピーのアイコン', '止まっている側の起動コマンドをコピーします。手元の端末で起動したいときに使います。コピーしても実行されません。'],
    ['空きスロット', 'worktree を作成するコマンドをコピーできます。'],
    ['すぐログインする', 'メールとパスワードを個別に、またはまとめてコピーできます。認証情報はチャットに貼り付けないでください。'],
  ]],
] as const

const stateIds = new Map<string, string>(Object.entries(labels).map(([key, label]) => [label, 'state-' + key]))

export function SlotHelp() {
  const [anchor, setAnchor] = useState(location.hash.slice(1))
  useEffect(() => {
    const sync = () => setAnchor(location.hash.slice(1))
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  useEffect(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView?.({ block: 'start' })
  }, [anchor])
  return (
    <div lang="ja">
      <title>スロットのヘルプ | kotlin dashboard</title>
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-[1000px] items-center gap-3 px-6"><Logo /><b>kotlin dashboard</b>
          <a className="ml-auto" href="/#slots">スロットを開く</a>
        </div>
      </header>
      <main className="guide">
        <div className="text-xs font-semibold text-accent">kotlin dashboard　/　操作ガイド</div>
        <h1>スロットのヘルプ</h1>
        <p>ローカル開発環境の mypage と admin の API・Web を、この Mac の上で起動・停止する画面です。操作は 127.0.0.1 で動く dashboard の API だけが受け付けます。</p>
        <div className="mt-7 grid gap-6 md:grid-cols-[180px_1fr]">
          <aside><b>このページの内容</b>{chapters.map(([name], i) => <a key={name} href={'#part' + i}>{name}</a>)}<a href="#gemini">Gemini に相談する</a></aside>
          <div className="grid gap-4">
            {chapters.map(([name, items], i) => (
              <article className="panel" key={name} id={'part' + i}>
                <h2>{name}</h2>
                <dl>
                  {items.map(([term, detail]) => (
                    <div id={stateIds.get(term)} aria-current={anchor === stateIds.get(term) ? 'location' : undefined} className={stateIds.has(term) ? 'state-entry' : 'contents'} key={term}>
                      <dt>{term}</dt><dd>{detail}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
            <article className="panel" id="gemini"><h2>Gemini に相談する</h2>
              <p>Chrome でこのヘルプを開き、ブラウザ上部の「Gemini に相談」を押します。共有対象がこのヘルプのタブだけになっていることを確認してから質問してください。</p>
              <blockquote className="my-3 rounded-md bg-accent-soft p-3">このヘルプをもとに、mypage の API を止めずに Web だけを起動する手順を教えて。</blockquote>
              <p>実際の稼働状況とログは元のタブで確認してください。このヘルプには現在の状態やログ本文は含まれません。ログを貼り付けて相談するときは、伏せ字以外にも社外に出せない内容が無いか確かめてください。</p>
            </article>
          </div>
        </div>
      </main>
    </div>
  )
}

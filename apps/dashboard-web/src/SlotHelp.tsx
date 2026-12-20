import {useEffect, useState} from 'react'
import {labels} from './slotStatus'
import { Logo } from './components'

const chapters = [
  ['操作の範囲', [
    ['スロット', '同じ LOCAL_SLOT を使う作業ディレクトリ（worktree）のまとまりです。まず slot 番号とブランチを確認します。'],
    ['API・Web', 'アプリの行で、操作するサービスのポート番号を確認します。「起動」「停止」はそのサービスだけに作用します。丸い矢印で停止後に再起動します。'],
    ['アプリ全体', '「まとめて起動」「まとめて停止」で同じ行の API と Web を操作します。「再起動」は両方を起動し直します。'],
    ['一括操作', 'スロット右上の「一括起動」「一括停止」は、そのスロットの mypage と admin の API・Web が対象です。稼働数の分母はこの4つです。ほかのスロットには影響しません。'],
    ['dashboard', '管理画面自身は状態の表示のみです。一括停止の対象にも含まれません。'],
  ]],
  ['状態と対処方法', [
    ['停止中', '利用するサービスの「起動」を押します。'],
    ['起動処理中', '起動が完了するまで待ちます。処理中は同じ対象への操作が無効になります。'],
    ['稼働中', 'サービスが動いています。Web が稼働中なら「開く」でリンク先を確認できます。'],
    ['一部稼働', 'API と Web の片方だけが動いています。「残りを起動」で、動いている側を止めずにもう片方を起動できます。'],
    ['起動失敗', '該当サービスの「ログを見る」で原因を確認します。例では slot 1 の admin API がポート 8201 の競合で失敗しています。「閉じる」で戻り、API の「起動」で再試行できます。'],
    ['停止処理中', '停止が完了するまで待ちます。再起動の場合は、このあと自動で起動処理に進みます。'],
  ]],
  ['リンクとコピー', [
    ['開く・DB を見る', '「開く」はアプリの Web、「DB を見る」は元の Dashboard の DB 画面を別タブで開きます。モックで起動しても実際の接続先は変わりません。'],
    ['リンクのアイコン', 'そのアプリの Web の URL をコピーします。'],
    ['コピーのアイコン', '起動コマンドをコピーします。一部稼働なら停止している側のコマンドだけをコピーします。コピーしても実行されません。'],
    ['空きスロット', 'worktree を作成するコマンドをコピーできます。'],
    ['すぐログインする', 'メールとパスワードを個別に、またはまとめてコピーできます。認証情報はチャットに貼り付けないでください。'],
    ['初期状態に戻す', 'すべてのスロットの操作をリセットします。失敗ログをもう一度試すときにも使えます。'],
  ]],
] as const

const stateIds = new Map<string,string>(Object.entries(labels).map(([key,label])=>[label,'state-'+key]))

export function SlotHelp() {
  const [anchor,setAnchor] = useState(location.hash.slice(1))
  useEffect(() => {
    const sync = () => setAnchor(location.hash.slice(1))
    window.addEventListener('hashchange',sync)
    return () => window.removeEventListener('hashchange',sync)
  }, [])
  useEffect(() => {
    if (anchor) document.getElementById(anchor)?.scrollIntoView({block:'start'})
  }, [anchor])
  return <div lang="ja">
    <title>スロットのヘルプ | kotlin dashboard</title>
    <header className="border-b border-line bg-surface">
      <div className="preview flex h-14 items-center gap-3"><Logo/><b>kotlin dashboard</b>
        <a className="ml-auto" href="/slots-b">スロットを開く ↗</a>
      </div>
    </header>
    <main className="guide">
      <div className="text-xs font-semibold text-accent">kotlin dashboard　/　操作ガイド</div>
      <h1>スロットのヘルプ</h1>
      <p>ローカル開発環境の mypage と admin を管理する画面です。プロトタイプでは起動・停止・再起動を画面上で再現します。実際のプロセスは変わりません。</p>
      <div className="mt-7 grid gap-6 md:grid-cols-[180px_1fr]">
        <aside><b>このページの内容</b>{chapters.map(([name],i)=><a key={name} href={'#part'+i}>{name}</a>)}<a href="#gemini">Gemini に相談する</a></aside>
        <div className="grid gap-4">
          {chapters.map(([name,items],i)=><article className="panel" key={name} id={'part'+i}>
            <h2>{name}</h2><dl>{items.map(([term,detail])=><div id={stateIds.get(term)} aria-current={anchor===stateIds.get(term)?"location":undefined} className={stateIds.has(term)?"state-entry":"contents"} key={term}><dt>{term}</dt><dd>{detail}</dd></div>)}</dl>
          </article>)}
          <article className="panel" id="gemini"><h2>Gemini に相談する</h2>
            <p>Chrome でこのヘルプを開き、ブラウザ上部の「Gemini に相談」を押します。共有対象がこのヘルプのタブだけになっていることを確認してから質問してください。</p>
            <blockquote className="my-3 rounded-md bg-accent-soft p-3">このヘルプをもとに、mypage の API を止めずに Web だけを起動する手順を教えて。</blockquote>
            <p>実際の稼働状況は元のタブで確認してください。このヘルプには現在の状態やログ本文は含まれません。</p>
          </article>
        </div>
      </div>
    </main>
  </div>
}

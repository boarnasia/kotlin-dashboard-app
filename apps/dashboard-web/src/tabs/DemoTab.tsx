import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import demo from '../../../../docs/kotlin-demo.md?raw'

export function DemoTab() {
  return (
    <article className="markdown panel max-w-4xl p-4 sm:p-6">
      <Markdown remarkPlugins={[remarkGfm]}>{demo}</Markdown>
    </article>
  )
}

import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import demo from '../../../../docs/kotlin-demo.md?raw'

export function DemoTab() {
  return (
    <article className="markdown max-w-4xl rounded border border-gray-200 bg-white p-6">
      <Markdown remarkPlugins={[remarkGfm]}>{demo}</Markdown>
    </article>
  )
}

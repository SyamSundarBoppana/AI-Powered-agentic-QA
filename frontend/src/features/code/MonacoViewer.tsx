import { useEffect, useRef } from 'react'
import * as monaco from 'monaco-editor/editor/editor.api'
import 'monaco-editor/languages/definitions/typescript/register'
import 'monaco-editor/languages/definitions/javascript/register'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'

// Bundled locally (no CDN) so the demo works offline.
self.MonacoEnvironment = { getWorker: () => new EditorWorker() }

// Light theme matching src/index.css
monaco.editor.defineTheme('flight-recorder', {
  base: 'vs',
  inherit: true,
  rules: [
    { token: 'keyword', foreground: 'B54708' },
    { token: 'string', foreground: '067647' },
    { token: 'number', foreground: '7A2EE6' },
    { token: 'comment', foreground: '667085', fontStyle: 'italic' },
    { token: 'type', foreground: '026AA2' },
    { token: 'identifier', foreground: '101828' },
  ],
  colors: {
    'editor.background': '#FFFFFF',
    'editor.foreground': '#101828',
    'editorLineNumber.foreground': '#98A2B3',
    'editorLineNumber.activeForeground': '#475467',
    'editor.lineHighlightBackground': '#F4F6F9',
    'editor.lineHighlightBorder': '#00000000',
    'editor.selectionBackground': '#F59E0B40',
    'editorCursor.foreground': '#B54708',
    'scrollbarSlider.background': '#10182822',
    'editorIndentGuide.background1': '#E2E7EE',
  },
})

const languageFor = (path: string) =>
  path.endsWith('.ts') || path.endsWith('.tsx') ? 'typescript' : path.endsWith('.json') || path.endsWith('.js') ? 'javascript' : 'plaintext'

/** Read-only Monaco editor for generated test files. */
export default function MonacoViewer({ path, value }: { path: string; value: string }) {
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)

  useEffect(() => {
    if (!host.current) return
    editor.current = monaco.editor.create(host.current, {
      readOnly: true,
      domReadOnly: true,
      theme: 'flight-recorder',
      fontFamily: "'JetBrains Mono Variable', ui-monospace, monospace",
      fontSize: 15,
      lineHeight: 24,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      automaticLayout: true,
      renderLineHighlight: 'line',
      padding: { top: 16, bottom: 16 },
      fontLigatures: true,
      ariaLabel: 'Generated test code (read-only)',
    })
    return () => {
      editor.current?.getModel()?.dispose()
      editor.current?.dispose()
      editor.current = null
    }
  }, [])

  useEffect(() => {
    const ed = editor.current
    if (!ed) return
    const old = ed.getModel()
    ed.setModel(monaco.editor.createModel(value, languageFor(path)))
    old?.dispose()
    ed.setScrollTop(0)
  }, [path, value])

  return <div ref={host} className="h-full w-full" data-testid="monaco" />
}

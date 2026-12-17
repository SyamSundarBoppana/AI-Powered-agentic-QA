import { useRef, useState, type DragEvent } from 'react'
import { FileText, Upload, X } from 'lucide-react'
import { formatBytes } from '@/utils/format'
import { cn } from '@/lib/cn'

/** Drag-and-drop file picker with type and size checks. Files stay in memory until the form is sent. */
export function FileDrop({
  id,
  files,
  onChange,
  accept,
  maxBytes,
  multiple = true,
  describedBy,
  onError,
  label = 'Selected files',
}: {
  id: string
  files: File[]
  onChange: (files: File[]) => void
  accept: string[]
  maxBytes: number
  multiple?: boolean
  describedBy?: string
  onError: (message: string | undefined) => void
  label?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const add = (list: FileList | File[]) => {
    const next = multiple ? [...files] : []
    let error: string | undefined
    for (const f of Array.from(list)) {
      const ext = f.name.slice(f.name.lastIndexOf('.')).toLowerCase()
      if (!accept.includes(ext)) {
        error = `${f.name}: only ${accept.join(', ')} files are accepted.`
        continue
      }
      if (f.size > maxBytes) {
        error = `${f.name} is larger than ${formatBytes(maxBytes)}.`
        continue
      }
      if (!next.some((x) => x.name === f.name && x.size === f.size)) next.push(f)
    }
    onError(error)
    onChange(multiple ? next : next.slice(-1))
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    add(e.dataTransfer.files)
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-1.5 rounded-[12px] border border-dashed px-4 py-5 text-center transition-colors',
          dragging ? 'border-signal bg-signal-soft' : 'border-line-strong bg-raised/50',
        )}
        data-testid={`${id}-dropzone`}
      >
        <Upload className={cn('size-5', dragging ? 'text-signal' : 'text-dim')} aria-hidden />
        <p className="text-[0.9rem] text-muted">
          Drop {multiple ? 'files' : 'a file'} here or{' '}
          <button type="button" className="font-medium text-fg underline underline-offset-2 hover:no-underline" onClick={() => ref.current?.click()}>
            browse
          </button>
        </p>
        <input
          ref={ref}
          id={id}
          type="file"
          accept={accept.join(',')}
          multiple={multiple}
          className="sr-only"
          aria-describedby={describedBy}
          onChange={(e) => {
            if (e.target.files) add(e.target.files)
            e.target.value = ''
          }}
        />
      </div>
      {files.length > 0 && (
        <ul className="mt-2 space-y-1.5" aria-label={label}>
          {files.map((f) => (
            <li key={f.name + f.size} className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-[0.85rem]">
              <FileText className="size-4 text-dim" aria-hidden />
              <span className="truncate font-mono">{f.name}</span>
              <span className="ml-auto shrink-0 text-dim">{formatBytes(f.size)}</span>
              <button type="button" onClick={() => onChange(files.filter((x) => x !== f))} aria-label={`Remove ${f.name}`} className="text-dim hover:text-fg">
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

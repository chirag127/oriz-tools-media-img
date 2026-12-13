export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Wire drag and drop on an element. Adds `is-dragover` while a file is over it. Returns a cleanup function. */
export function onDropZone(el: HTMLElement, cb: (files: File[]) => void): () => void {
  const over = (e: DragEvent) => {
    e.preventDefault()
    el.classList.add('is-dragover')
  }
  const leave = () => el.classList.remove('is-dragover')
  const drop = (e: DragEvent) => {
    e.preventDefault()
    leave()
    const files = Array.from(e.dataTransfer?.files ?? [])
    if (files.length) cb(files)
  }
  el.addEventListener('dragover', over)
  el.addEventListener('dragleave', leave)
  el.addEventListener('drop', drop)
  return () => {
    el.removeEventListener('dragover', over)
    el.removeEventListener('dragleave', leave)
    el.removeEventListener('drop', drop)
  }
}

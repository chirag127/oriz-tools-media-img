import type { ReactNode } from 'react'
import { downloadBlob, formatBytes, onDropZone } from '../lib/file'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import BeforeAfter from './BeforeAfter'
import CropOverlay from './CropOverlay'
import { Badge } from '@chirag127/oriz-shell/ui/badge'
import { Button } from '@chirag127/oriz-shell/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@chirag127/oriz-shell/ui/card'
import { Input } from '@chirag127/oriz-shell/ui/input'
import { Label } from '@chirag127/oriz-shell/ui/label'
import { NativeSelect } from '@chirag127/oriz-shell/ui/native-select'
import { Tabs, TabsList, TabsTrigger } from '@chirag127/oriz-shell/ui/tabs'
import '../styles/studio.css'
import {
  type CropRect,
  type LoadedImage,
  convert,
  crop as cropOp,
  loadImage,
  resize as resizeOp,
  toDataURL,
} from '../lib/canvas'
import { type Fmt, renameForOp } from '../lib/imageMath'

type Tab = 'resize' | 'crop' | 'compress' | 'convert' | 'strip'

const TABS: { id: Tab; label: string; desc: string }[] = [
  { id: 'resize', label: 'Resize', desc: 'Scale by max box or percent' },
  { id: 'crop', label: 'Crop', desc: 'Drag a region to keep' },
  { id: 'compress', label: 'Compress', desc: 'Shrink file size to a target' },
  { id: 'convert', label: 'Convert', desc: 'PNG · JPEG · WebP' },
  { id: 'strip', label: 'Strip EXIF', desc: 'Remove all metadata + GPS' },
]

const revoke = (u: string) => u?.startsWith('blob:') && URL.revokeObjectURL(u)

export default function Studio() {
  const [img, setImg] = useState<LoadedImage | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [beforeUrl, setBeforeUrl] = useState('')
  const [afterUrl, setAfterUrl] = useState('')
  const [previewUrl, setPreviewUrl] = useState('') // scaled data url for crop overlay
  const [resultBlob, setResultBlob] = useState<Blob | null>(null)
  const [tab, setTab] = useState<Tab>('resize')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  // controls
  const [rMode, setRMode] = useState<'fit' | 'percent'>('fit')
  const [maxW, setMaxW] = useState(1600)
  const [maxH, setMaxH] = useState(1600)
  const [percent, setPercent] = useState(50)
  const [upscale, setUpscale] = useState(false)
  const [fmt, setFmt] = useState<Fmt>('jpeg')
  const [quality, setQuality] = useState(82)
  const [targetMB, setTargetMB] = useState(0.5)
  const [cropRect, setCropRect] = useState<CropRect | null>(null)

  // AI
  const [aiBusy, setAiBusy] = useState(false)
  const [aiText, setAiText] = useState('')
  const [aiErr, setAiErr] = useState('')

  // bg removal
  const [bgBusy, setBgBusy] = useState(false)
  const [bgMsg, setBgMsg] = useState('')

  const dropRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const accept = useCallback(async (f: File) => {
    if (!f.type.startsWith('image/')) {
      setErr('Not an image file.')
      return
    }
    setErr('')
    setAiText('')
    setAiErr('')
    setResultBlob(null)
    setAfterUrl((prev) => {
      revoke(prev)
      return ''
    })
    try {
      const loaded = await loadImage(f)
      setImg(loaded)
      setFile(f)
      setBeforeUrl((prev) => {
        revoke(prev)
        return URL.createObjectURL(f)
      })
      setPreviewUrl(await toDataURL(loaded, 900))
      if (loaded.width < 2400) setMaxW(Math.min(1600, loaded.width))
    } catch (e) {
      setErr(`Could not decode image: ${(e as Error).message}`)
    }
  }, [])

  useEffect(() => {
    const el = dropRef.current
    if (!el) return
    return onDropZone(el, (files) => files[0] && accept(files[0]))
  }, [accept])

  const outFmt: Fmt = tab === 'strip' && img ? guessFmt(img.type) : fmt

  const run = useCallback(async () => {
    if (!img || !file) return
    setBusy(true)
    setErr('')
    try {
      let blob: Blob
      if (tab === 'resize') {
        blob = await resizeOp(img, { mode: rMode, maxW, maxH, percent, upscale }, fmt, quality)
      } else if (tab === 'crop') {
        if (!cropRect) throw new Error('Draw a crop region first.')
        blob = await cropOp(img, cropRect, fmt, quality)
      } else if (tab === 'convert') {
        blob = await convert(img, fmt, quality)
      } else if (tab === 'strip') {
        // re-encode same format, full quality → drops EXIF/GPS
        blob = await convert(img, outFmt, 95)
      } else {
        // compress: lazy-load browser-image-compression
        const { default: imageCompression } = await import('browser-image-compression')
        blob = await imageCompression(file, {
          maxSizeMB: targetMB,
          useWebWorker: true,
          fileType: MIMEof(fmt),
          initialQuality: quality / 100,
          maxWidthOrHeight: Math.max(img.width, img.height),
        })
      }
      setResultBlob(blob)
      setAfterUrl((prev) => {
        revoke(prev)
        return URL.createObjectURL(blob)
      })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }, [img, file, tab, rMode, maxW, maxH, percent, upscale, fmt, quality, targetMB, cropRect, outFmt])

  const download = useCallback(() => {
    if (!resultBlob || !img) return
    const op = tab === 'strip' ? 'clean' : tab
    downloadBlob(resultBlob, renameForOp(img.name, tab === 'strip' ? outFmt : fmt, op))
  }, [resultBlob, img, tab, fmt, outFmt])

  const genAlt = useCallback(async () => {
    if (!img) return
    setAiBusy(true)
    setAiErr('')
    setAiText('')
    try {
      const { createAiClient } = await import('@chirag127/oriz-ai')
      const dataUrl = await toDataURL(img, 512, 'jpeg', 65)
      const out = await createAiClient().chat({
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Write one concise, descriptive alt-text sentence (max 18 words) for this image. Plain text only, no quotes.' },
              { type: 'image_url', image_url: { url: dataUrl } },
            ],
          },
        ],
      }).text
      setAiText(out.trim())
    } catch {
      setAiErr('AI unavailable right now — all providers busy. Core tools still work.')
    } finally {
      setAiBusy(false)
    }
  }, [img])

  const removeBg = useCallback(async () => {
    if (!file) return
    setBgBusy(true)
    setBgMsg('Loading model (~40 MB, first run only)…')
    try {
      const bgUrl = 'https://esm.sh/@imgly/background-removal@1.7.0'
      const { removeBackground } = (await import(/* @vite-ignore */ bgUrl)) as typeof import('@imgly/background-removal')
      setBgMsg('Cutting out subject…')
      const blob = await removeBackground(file)
      setResultBlob(blob)
      setFmt('png')
      setAfterUrl((prev) => {
        revoke(prev)
        return URL.createObjectURL(blob)
      })
      setBgMsg('')
    } catch (e) {
      setBgMsg(`Background removal failed: ${(e as Error).message}`)
    } finally {
      setBgBusy(false)
    }
  }, [file])

  const stats = useMemo(() => {
    if (!img || !resultBlob) return null
    const delta = img.size - resultBlob.size
    const pct = img.size ? Math.round((delta / img.size) * 100) : 0
    return { orig: img.size, out: resultBlob.size, pct }
  }, [img, resultBlob])

  const resetResult = (next: Tab) => {
    setTab(next)
    setResultBlob(null)
    setAfterUrl((p) => {
      revoke(p)
      return ''
    })
  }
  const spin = <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />

  return (
    <div className="image-studio grid gap-6">
      <Card
        ref={dropRef}
        className="drop items-center border-2 border-dashed px-6 py-12 text-center transition-colors hover:border-primary hover:bg-muted [&.is-dragover]:border-primary [&.is-dragover]:bg-muted"
      >
        <div className="text-4xl" aria-hidden="true">
          🖼️
        </div>
        <p className="font-semibold">{img ? 'Load a different image' : 'Drop an image or browse'}</p>
        <p className="max-w-prose text-sm text-muted-foreground">PNG · JPEG · WebP · GIF · BMP — core editing stays in your browser. Optional AI captions send a resized image to external providers.</p>
        <Button type="button" onClick={() => fileRef.current?.click()}>
          Choose image
        </Button>
        <Input
          ref={fileRef}
          id="file-in"
          type="file"
          accept="image/*"
          aria-label="Choose an image file"
          className="sr-only"
          onChange={(e) => e.target.files?.[0] && accept(e.target.files[0])}
        />
      </Card>

      {err && !img && <p className="text-sm text-destructive">{err}</p>}

      {img && (
        <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.9fr)] xl:items-start">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Preview</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {afterUrl && tab !== 'crop' ? (
                <BeforeAfter before={beforeUrl} after={afterUrl} alt={img.name} />
              ) : tab === 'crop' && previewUrl ? (
                <CropOverlay src={previewUrl} imgW={img.width} imgH={img.height} onChange={setCropRect} />
              ) : (
                <img className="preview checker" src={beforeUrl} alt={img.name} />
              )}
              <div className="grid gap-1 text-sm text-muted-foreground">
                <span>
                  <strong className="text-foreground">{img.name}</strong> · {img.width}×{img.height}px ·{' '}
                  {formatBytes(img.size)}
                </span>
                {stats && (
                  <span className="flex flex-wrap items-center gap-2 tabular-nums">
                    Result: <strong className="text-foreground">{formatBytes(stats.out)}</strong>
                    {stats.pct > 0 ? (
                      <Badge>−{stats.pct}%</Badge>
                    ) : stats.pct < 0 ? (
                      <Badge variant="secondary">+{-stats.pct}%</Badge>
                    ) : null}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          <Card className="min-w-0">
            <CardHeader>
              <CardTitle>Options</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Tabs value={tab} onValueChange={(v) => resetResult(v as Tab)}>
                <TabsList aria-label="Tools" className="h-auto w-full flex-wrap justify-start">
                  {TABS.map((t) => (
                    <TabsTrigger key={t.id} value={t.id} className="flex-none">
                      {t.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              <Controls
                tab={tab}
                rMode={rMode}
                setRMode={setRMode}
                maxW={maxW}
                setMaxW={setMaxW}
                maxH={maxH}
                setMaxH={setMaxH}
                percent={percent}
                setPercent={setPercent}
                upscale={upscale}
                setUpscale={setUpscale}
                fmt={fmt}
                setFmt={setFmt}
                quality={quality}
                setQuality={setQuality}
                targetMB={targetMB}
                setTargetMB={setTargetMB}
                imgType={img.type}
              />

              <div className="flex flex-wrap gap-3">
                <Button onClick={run} disabled={busy}>
                  {busy ? spin : null}
                  {busy ? 'Working…' : label(tab)}
                </Button>
                <Button variant="outline" className="h-auto min-h-9 max-w-full whitespace-normal" onClick={download} disabled={!resultBlob}>
                  ⬇ Download {resultBlob ? `(${formatBytes(resultBlob.size)})` : ''}
                </Button>
              </div>
              {err && <p className="text-sm text-destructive">{err}</p>}

              <Card size="sm" className="bg-muted">
                <CardContent className="grid gap-2">
                  <strong>AI caption</strong>
                  <p id="ai-caption-privacy" className="text-sm text-muted-foreground">Generate alt-text sends a resized copy of this image to external AI providers. Use it only for images you are comfortable sharing. Core editing does not upload your image.</p>
                  <div>
                    <Button variant="outline" onClick={genAlt} disabled={aiBusy} aria-describedby="ai-caption-privacy">
                      {aiBusy ? spin : '✨'}
                      {aiBusy ? 'Thinking…' : 'Generate alt-text'}
                    </Button>
                  </div>
                  {aiText && <p className="italic">“{aiText}”</p>}
                  {aiErr && <p className="text-sm text-destructive">{aiErr}</p>}
                </CardContent>
              </Card>

              <Card size="sm" className="bg-muted">
                <CardContent className="grid gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>Cut out background</strong>
                    <Badge variant="secondary">lazy · ~40 MB model, opt-in</Badge>
                  </div>
                  <div>
                    <Button variant="outline" onClick={removeBg} disabled={bgBusy}>
                      {bgBusy ? spin : '✂️'}
                      {bgBusy ? 'Working…' : 'Remove background'}
                    </Button>
                  </div>
                  {bgMsg && <p className="text-sm text-muted-foreground">{bgMsg}</p>}
                </CardContent>
              </Card>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}

function label(tab: Tab): string {
  return tab === 'strip' ? 'Strip metadata' : tab === 'compress' ? 'Compress' : tab === 'crop' ? 'Apply crop' : tab === 'convert' ? 'Convert' : 'Resize'
}

function guessFmt(type: string): Fmt {
  if (type.includes('png')) return 'png'
  if (type.includes('webp')) return 'webp'
  return 'jpeg'
}
function MIMEof(f: Fmt): string {
  return f === 'png' ? 'image/png' : f === 'webp' ? 'image/webp' : 'image/jpeg'
}

interface CtlProps {
  tab: Tab
  rMode: 'fit' | 'percent'
  setRMode: (v: 'fit' | 'percent') => void
  maxW: number
  setMaxW: (v: number) => void
  maxH: number
  setMaxH: (v: number) => void
  percent: number
  setPercent: (v: number) => void
  upscale: boolean
  setUpscale: (v: boolean) => void
  fmt: Fmt
  setFmt: (v: Fmt) => void
  quality: number
  setQuality: (v: number) => void
  targetMB: number
  setTargetMB: (v: number) => void
  imgType: string
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className="text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  )
}

function Controls(p: CtlProps) {
  const fmtSelect = (
    <Field id="fmt" label="Output format">
      <NativeSelect id="fmt" className="w-full" value={p.fmt} onChange={(e) => p.setFmt(e.target.value as Fmt)}>
        <option value="jpeg">JPEG (.jpg)</option>
        <option value="png">PNG (.png)</option>
        <option value="webp">WebP (.webp)</option>
      </NativeSelect>
    </Field>
  )
  const qualitySlider = p.fmt !== 'png' && (
    <Field id="q" label={`Quality — ${p.quality}`}>
      <input
        id="q"
        type="range"
        min={1}
        max={100}
        className="w-full accent-primary"
        value={p.quality}
        onChange={(e) => p.setQuality(+e.target.value)}
      />
    </Field>
  )
  const hint = 'text-sm text-muted-foreground'

  if (p.tab === 'resize')
    return (
      <div className="grid gap-4">
        <div className="grid gap-2">
          <Label className="text-muted-foreground">Mode</Label>
          <Tabs value={p.rMode} onValueChange={(v) => p.setRMode(v as 'fit' | 'percent')}>
            <TabsList aria-label="Resize mode">
              <TabsTrigger value="fit">Fit box</TabsTrigger>
              <TabsTrigger value="percent">Percent</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        {p.rMode === 'fit' ? (
          <div className="grid grid-cols-2 gap-3">
            <Field id="mw" label="Max width (px)">
              <Input id="mw" type="number" min={1} value={p.maxW} onChange={(e) => p.setMaxW(+e.target.value)} />
            </Field>
            <Field id="mh" label="Max height (px)">
              <Input id="mh" type="number" min={1} value={p.maxH} onChange={(e) => p.setMaxH(+e.target.value)} />
            </Field>
          </div>
        ) : (
          <Field id="pc" label={`Scale — ${p.percent}%`}>
            <input
              id="pc"
              type="range"
              min={1}
              max={300}
              className="w-full accent-primary"
              value={p.percent}
              onChange={(e) => p.setPercent(+e.target.value)}
            />
          </Field>
        )}
        <Label htmlFor="up" className="text-muted-foreground">
          <input
            id="up"
            type="checkbox"
            className="accent-primary"
            checked={p.upscale}
            onChange={(e) => p.setUpscale(e.target.checked)}
          />
          Allow upscaling
        </Label>
        {fmtSelect}
        {qualitySlider}
      </div>
    )

  if (p.tab === 'crop')
    return (
      <div className="grid gap-4">
        <p className={hint}>Drag the box on the preview; drag its corner to resize.</p>
        {fmtSelect}
        {qualitySlider}
      </div>
    )

  if (p.tab === 'compress')
    return (
      <div className="grid gap-4">
        <Field id="tmb" label={`Target size — ${p.targetMB} MB`}>
          <input
            id="tmb"
            type="range"
            min={0.05}
            max={5}
            step={0.05}
            className="w-full accent-primary"
            value={p.targetMB}
            onChange={(e) => p.setTargetMB(+e.target.value)}
          />
        </Field>
        {fmtSelect}
        {qualitySlider}
        <p className={hint}>Uses browser-image-compression in a web worker (lazy-loaded on run).</p>
      </div>
    )

  if (p.tab === 'convert')
    return (
      <div className="grid gap-4">
        {fmtSelect}
        {qualitySlider}
      </div>
    )

  // strip
  return (
    <p className={hint}>
      Re-encodes the image through canvas — dropping ALL EXIF, GPS, and camera metadata. Output keeps the original
      format ({guessFmt(p.imgType).toUpperCase()}) at high quality.
    </p>
  )
}

import type { LoadedImage } from './canvas'

/** Tracks the current image and invalidates async work when its context changes. */
export class Generations {
  private image = 0
  private operation = 0
  private current: { value: LoadedImage; uses: number } | null = null

  invalidateImage(): number {
    this.image++
    this.operation++
    if (this.current) {
      this.release(this.current)
      this.current = null
    }
    return this.image
  }

  invalidateOperation(): void { this.operation++ }
  isImage(generation: number): boolean { return this.image === generation }
  isCurrent(token: { image: number; operation: number }): boolean {
    return this.image === token.image && this.operation === token.operation
  }
  token(): { image: number; operation: number } {
    return { image: this.image, operation: this.operation }
  }
  install(value: LoadedImage): void { this.current = { value, uses: 1 } }
  acquire(): () => void {
    const entry = this.current
    if (!entry) return () => {}
    entry.uses++
    return () => this.release(entry)
  }
  private release(entry: { value: LoadedImage; uses: number }): void {
    if (--entry.uses === 0) entry.value.bitmap.close()
  }
}

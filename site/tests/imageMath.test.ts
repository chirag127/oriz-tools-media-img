import { describe, expect, it } from 'vitest'
import { clampCrop, EXT, fitDimensions, MIME, qualityToUnit, renameForOp, scaleByPercent, stripsMetadata } from '../src/lib/imageMath'

describe('fitDimensions', () => {
  it('shrinks to fit box preserving aspect', () => {
    expect(fitDimensions(4000, 2000, 1000, 1000)).toEqual({ width: 1000, height: 500 })
  })
  it('does not upscale by default', () => {
    expect(fitDimensions(100, 100, 1000, 1000)).toEqual({ width: 100, height: 100 })
  })
  it('upscales when allowed', () => {
    expect(fitDimensions(100, 100, 400, 400, true)).toEqual({ width: 400, height: 400 })
  })
  it('never returns < 1px', () => {
    const r = fitDimensions(4000, 1, 10, 10)
    expect(r.height).toBeGreaterThanOrEqual(1)
  })
  it('handles zero input', () => {
    expect(fitDimensions(0, 0, 100, 100)).toEqual({ width: 0, height: 0 })
  })
  it('returns zero for negative input', () => {
    expect(fitDimensions(-5, 100, 100, 100)).toEqual({ width: 0, height: 0 })
  })
  it('uses the tighter axis when box is not square', () => {
    expect(fitDimensions(1000, 1000, 200, 400)).toEqual({ width: 200, height: 200 })
  })
})

describe('scaleByPercent', () => {
  it('50% halves', () => {
    expect(scaleByPercent(800, 600, 50)).toEqual({ width: 400, height: 300 })
  })
  it('100% unchanged', () => {
    expect(scaleByPercent(800, 600, 100)).toEqual({ width: 800, height: 600 })
  })
  it('floors at 1px', () => {
    expect(scaleByPercent(10, 10, 1)).toEqual({ width: 1, height: 1 })
  })
})

describe('clampCrop', () => {
  it('keeps in-bounds rect intact', () => {
    expect(clampCrop(10, 10, 50, 50, 200, 200)).toEqual({ x: 10, y: 10, width: 50, height: 50 })
  })
  it('clamps overflow width', () => {
    expect(clampCrop(180, 0, 100, 50, 200, 200)).toEqual({ x: 180, y: 0, width: 20, height: 50 })
  })
  it('clamps negative origin', () => {
    const r = clampCrop(-20, -20, 50, 50, 200, 200)
    expect(r.x).toBe(0)
    expect(r.y).toBe(0)
  })
  it('keeps a pixel when the crop origin rounds to the image edge', () => {
    expect(clampCrop(9.6, 9.6, 0.5, 0.5, 10, 10)).toEqual({ x: 9, y: 9, width: 1, height: 1 })
    expect(clampCrop(20, 20, 5, 5, 10, 10)).toEqual({ x: 9, y: 9, width: 1, height: 1 })
  })
  it('rounds fractional coords', () => {
    expect(clampCrop(10.4, 10.6, 50.5, 49.4, 200, 200)).toEqual({ x: 10, y: 11, width: 51, height: 49 })
  })
})

describe('renameForOp', () => {
  it('swaps extension + tags op', () => {
    expect(renameForOp('beach.png', 'jpeg', 'resized')).toBe('beach-resized.jpg')
  })
  it('handles no extension', () => {
    expect(renameForOp('beach', 'webp', 'converted')).toBe('beach-converted.webp')
  })
  it('replaces only the last extension', () => {
    expect(renameForOp('photo.final.png', 'jpeg', 'resized')).toBe('photo.final-resized.jpg')
  })
})

describe('qualityToUnit', () => {
  it('maps 80 -> 0.8', () => {
    expect(qualityToUnit(80)).toBeCloseTo(0.8)
  })
  it('clamps range', () => {
    expect(qualityToUnit(0)).toBeCloseTo(0.01)
    expect(qualityToUnit(200)).toBe(1)
  })
})

describe('tables', () => {
  it('MIME + EXT cover all formats', () => {
    expect(MIME.jpeg).toBe('image/jpeg')
    expect(EXT.jpeg).toBe('jpg')
    expect(MIME.webp).toBe('image/webp')
  })
  it('png maps to native mime + ext', () => {
    expect(MIME.png).toBe('image/png')
    expect(EXT.png).toBe('png')
  })
})

describe('stripsMetadata', () => {
  it('canvas re-encode always strips', () => {
    expect(stripsMetadata()).toBe(true)
  })
})

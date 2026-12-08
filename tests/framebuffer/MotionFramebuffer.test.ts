import { describe, it, expect } from 'vitest';
import { MotionFramebuffer } from '../../src/framebuffer/MotionFramebuffer';

describe('MotionFramebuffer', () => {
  it('creates correct framebuffer size (160x144 = 23040 pixels)', () => {
    const fb = new MotionFramebuffer();
    expect(fb.getBuffer().length).toBe(160 * 144);
  });

  it('clears framebuffer with target ARGB color', () => {
    const fb = new MotionFramebuffer();
    fb.clear(0xff000000);
    const buffer = fb.getBuffer();
    expect(buffer[0]).toBe(0xff000000);
    expect(buffer[100]).toBe(0xff000000);
    expect(buffer[buffer.length - 1]).toBe(0xff000000);
  });

  it('writes and reads pixels at valid coordinates and returns 0 out-of-bounds', () => {
    const fb = new MotionFramebuffer();
    fb.clear(0xff000000);
    fb.setPixel(20, 10, 0xffffffff);
    const idx = 10 * 160 + 20;
    expect(fb.getBuffer()[idx]).toBe(0xffffffff);
    expect(fb.getPixel(20, 10)).toBe(0xffffffff);
    expect(fb.getPixel(-1, 0)).toBe(0);
    expect(fb.getPixel(160, 144)).toBe(0);
  });

  it('does not modify any pixel when coordinates are invalid', () => {
    const fb = new MotionFramebuffer();
    fb.clear(0xff000000);

    const before = [...fb.getBuffer()];

    fb.setPixel(-1, 0, 0xffffffff);
    fb.setPixel(160, 0, 0xffffffff);
    fb.setPixel(0, -1, 0xffffffff);
    fb.setPixel(0, 144, 0xffffffff);
    fb.setPixel(999, 999, 0xffffffff);

    const after = fb.getBuffer();
    const changedPixels = before.filter((v, i) => after[i] !== v).length;

    expect(changedPixels).toBe(0);
  });

  it('projects normalized landmark coordinates into center framebuffer pixel', () => {
    const fb = new MotionFramebuffer();
    fb.clear(0xff000000);
    fb.drawJoint(0.5 * 160, 0.5 * 144);
    const center = 72 * 160 + 80;
    expect(fb.getBuffer()[center]).toBe(0xffffffff);

    // Disc joint with radius > 0
    fb.drawJoint(40, 40, 0xff06b6d4, 2);
    expect(fb.getPixel(40, 40)).toBe(0xff06b6d4);
    expect(fb.getPixel(41, 41)).toBe(0xff06b6d4);
  });

  it('rasterizes skeleton bone line segments, packs RGB565, and converts RGBA bytes', () => {
    const fb = new MotionFramebuffer();
    fb.clear(0xff000000);
    fb.drawLine(10, 10, 30, 12, 0xffffffff);
    expect(fb.getPixel(10, 10)).toBe(0xffffffff);
    expect(fb.getPixel(30, 12)).toBe(0xffffffff);

    const rgb565 = fb.toRgb565Buffer();
    expect(rgb565.length).toBe(160 * 144);
    expect(rgb565[10 * 160 + 10]).toBe(0xffff);

    const rgba = new Uint8ClampedArray(160 * 144 * 4);
    fb.writeToRgbaBytes(rgba, true);
    const offsetOddRow = (11 * 160 + 10) * 4;
    expect(rgba[offsetOddRow + 3]).toBe(255);
  });

  it('passes built-in self-verification suite', () => {
    const results = MotionFramebuffer.runVerificationSuite();
    expect(results.length).toBeGreaterThanOrEqual(5);
    expect(results.every((r) => r.passed)).toBe(true);
  });
});

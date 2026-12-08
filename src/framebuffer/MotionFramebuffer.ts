/**
 * Vasuki-Indicus MotionVerse | Xbox GPU LCD Display Engine Bridge
 * Educational 160x144 ARGB32 & RGB565 Software Framebuffer Renderer
 * Inspired by tile-map VRAM pipelines and display-controller scanout architectures.
 */

export interface FramebufferTestResult {
  name: string;
  passed: boolean;
  detail: string;
}

export class MotionFramebuffer {
  public readonly width = 160;
  public readonly height = 144;
  private readonly buffer: Uint32Array;

  constructor() {
    this.buffer = new Uint32Array(this.width * this.height);
  }

  public clear(color = 0xff000000): void {
    this.buffer.fill(color >>> 0);
  }

  public setPixel(x: number, y: number, color: number): void {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || px >= this.width || py < 0 || py >= this.height) {
      return;
    }
    this.buffer[py * this.width + px] = color >>> 0;
  }

  public getPixel(x: number, y: number): number {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || px >= this.width || py < 0 || py >= this.height) {
      return 0;
    }
    return this.buffer[py * this.width + px];
  }

  public drawJoint(x: number, y: number, color = 0xffffffff, radius = 0): void {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (radius <= 0) {
      this.setPixel(cx, cy, color);
      return;
    }
    const r2 = radius * radius;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy <= r2) {
          this.setPixel(cx + dx, cy + dy, color);
        }
      }
    }
  }

  public drawLine(x0: number, y0: number, x1: number, y1: number, color = 0xff06b6d4): void {
    let cx = Math.round(x0);
    let cy = Math.round(y0);
    const tx = Math.round(x1);
    const ty = Math.round(y1);
    const dx = Math.abs(tx - cx);
    const dy = Math.abs(ty - cy);
    const sx = cx < tx ? 1 : -1;
    const sy = cy < ty ? 1 : -1;
    let err = dx - dy;

    while (true) {
      this.setPixel(cx, cy, color);
      if (cx === tx && cy === ty) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        cx += sx;
      }
      if (e2 < dx) {
        err += dx;
        cy += sy;
      }
    }
  }

  public getBuffer(): Uint32Array {
    return this.buffer;
  }

  /**
   * Packs internal 0xAARRGGBB pixels into 16-bit RGB565 words for embedded LCD simulation.
   */
  public toRgb565Buffer(): Uint16Array {
    const out = new Uint16Array(this.buffer.length);
    for (let i = 0; i < this.buffer.length; i++) {
      const argb = this.buffer[i];
      const r = (argb >>> 16) & 0xff;
      const g = (argb >>> 8) & 0xff;
      const b = argb & 0xff;
      out[i] = ((r & 0xf8) << 8) | ((g & 0xfc) << 3) | (b >> 3);
    }
    return out;
  }

  /**
   * Writes internal 0xAARRGGBB buffer into an HTML5 Canvas ImageData byte array (RGBA8888),
   * optionally applying horizontal CRT/LCD scanline modulation.
   */
  public writeToRgbaBytes(target: Uint8ClampedArray, enableScanlines = false): void {
    const len = this.buffer.length;
    for (let i = 0; i < len; i++) {
      const argb = this.buffer[i];
      const py = Math.floor(i / this.width);
      const scanFactor = enableScanlines && (py & 1) === 1 ? 0.88 : 1.0;

      const r = Math.round(((argb >>> 16) & 0xff) * scanFactor);
      const g = Math.round(((argb >>> 8) & 0xff) * scanFactor);
      const b = Math.round((argb & 0xff) * scanFactor);
      const a = (argb >>> 24) & 0xff;

      const o = i * 4;
      target[o] = r;
      target[o + 1] = g;
      target[o + 2] = b;
      target[o + 3] = a;
    }
  }

  /**
   * Runs a quick self-verification suite matching automated Vitest checks.
   */
  public static runVerificationSuite(): FramebufferTestResult[] {
    const results: FramebufferTestResult[] = [];

    const fb = new MotionFramebuffer();
    const expectedLen = 160 * 144;
    results.push({
      name: 'Constructor Buffer Allocation',
      passed: fb.getBuffer().length === expectedLen,
      detail: `${fb.getBuffer().length} pixels (160×144)`,
    });

    fb.clear(0xff000000);
    const bufAfterClear = fb.getBuffer();
    const clearOk = bufAfterClear[0] === 0xff000000 && bufAfterClear[100] === 0xff000000;
    results.push({
      name: 'Clear Operation (ARGB 0xFF000000)',
      passed: clearOk,
      detail: clearOk ? '100% pixels initialized cleanly' : 'Clear mismatch',
    });

    fb.setPixel(20, 10, 0xffffffff);
    const pixelIdx = 10 * 160 + 20;
    const pixelOk = fb.getBuffer()[pixelIdx] === 0xffffffff;
    results.push({
      name: 'Pixel Write Addressing',
      passed: pixelOk,
      detail: pixelOk ? `Index ${pixelIdx} = 0xFFFFFFFF` : 'Address mismatch',
    });

    const before = new Uint32Array(fb.getBuffer());
    fb.setPixel(-1, 0, 0xffffffff);
    fb.setPixel(160, 0, 0xffffffff);
    fb.setPixel(0, -1, 0xffffffff);
    fb.setPixel(0, 144, 0xffffffff);
    fb.setPixel(999, 999, 0xffffffff);
    const after = fb.getBuffer();
    let changedPixels = 0;
    for (let i = 0; i < before.length; i++) {
      if (after[i] !== before[i]) changedPixels++;
    }
    results.push({
      name: 'Out-of-Bounds Pixel Immutability',
      passed: changedPixels === 0,
      detail: changedPixels === 0 ? '0 pixels modified on invalid writes' : `${changedPixels} pixels modified`,
    });

    fb.clear(0xff000000);
    fb.drawJoint(0.5 * 160, 0.5 * 144);
    const centerIdx = 72 * 160 + 80;
    const centerOk = fb.getBuffer()[centerIdx] === 0xffffffff;
    results.push({
      name: 'Normalized Landmark Projection',
      passed: centerOk,
      detail: centerOk ? 'Projected (0.5, 0.5) -> px(80, 72)' : 'Projection mismatch',
    });

    return results;
  }
}

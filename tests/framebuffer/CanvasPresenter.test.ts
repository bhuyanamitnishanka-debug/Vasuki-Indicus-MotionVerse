import { describe, it, expect, vi } from 'vitest';
import { CanvasPresenter } from '../../src/framebuffer/CanvasPresenter';
import { MotionFramebuffer } from '../../src/framebuffer/MotionFramebuffer';

/**
 * Attaches an in-memory 2D Canvas ImageData backing store in jsdom
 * when native Cairo/node-canvas is absent, allowing real pixel readback tests.
 */
function attachMemory2DContext(canvas: HTMLCanvasElement): {
  getImageData: (sx: number, sy: number, sw: number, sh: number) => ImageData;
} {
  let backing = new Uint8ClampedArray(Math.max(1, canvas.width) * Math.max(1, canvas.height) * 4);

  const mockCtx = {
    createImageData(w: number, h: number): ImageData {
      return {
        width: w,
        height: h,
        data: new Uint8ClampedArray(w * h * 4),
        colorSpace: 'srgb',
      } as ImageData;
    },
    putImageData(imageData: ImageData, dx: number, dy: number): void {
      if (dx === 0 && dy === 0 && imageData.width === canvas.width && imageData.height === canvas.height) {
        backing = new Uint8ClampedArray(imageData.data);
      }
    },
    getImageData(sx: number, sy: number, sw: number, sh: number): ImageData {
      const out = new Uint8ClampedArray(sw * sh * 4);
      for (let row = 0; row < sh; row++) {
        for (let col = 0; col < sw; col++) {
          const srcIdx = ((sy + row) * canvas.width + (sx + col)) * 4;
          const dstIdx = (row * sw + col) * 4;
          out[dstIdx] = backing[srcIdx];
          out[dstIdx + 1] = backing[srcIdx + 1];
          out[dstIdx + 2] = backing[srcIdx + 2];
          out[dstIdx + 3] = backing[srcIdx + 3];
        }
      }
      return { width: sw, height: sh, data: out, colorSpace: 'srgb' } as ImageData;
    },
  };

  vi.spyOn(canvas, 'getContext').mockImplementation((contextId: string) => {
    if (contextId === '2d') {
      return mockCtx as unknown as CanvasRenderingContext2D;
    }
    return null;
  });

  return mockCtx;
}

describe('CanvasPresenter', () => {
  it('throws for width <= 0', () => {
    const canvas = document.createElement('canvas');
    const presenter = new CanvasPresenter(canvas);
    expect(() => presenter.present(new Uint32Array(1), 0, 1)).toThrow('Invalid width');
  });

  it('throws for height <= 0', () => {
    const canvas = document.createElement('canvas');
    const presenter = new CanvasPresenter(canvas);
    expect(() => presenter.present(new Uint32Array(1), 1, 0)).toThrow('Invalid height');
  });

  it('throws when buffer dimensions mismatch', () => {
    const canvas = document.createElement('canvas');
    const presenter = new CanvasPresenter(canvas);
    expect(() => presenter.present(new Uint32Array(5), 160, 144)).toThrow(
      'Buffer size mismatch'
    );
  });

  it('throws when 2D context is unavailable', () => {
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getContext').mockReturnValue(null);
    const presenter = new CanvasPresenter(canvas);

    expect(() => presenter.present(new Uint32Array(160 * 144), 160, 144)).toThrow(
      '2D context unavailable'
    );
  });

  it('updates canvas dimensions automatically when buffer size differs', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 10;
    canvas.height = 10;
    attachMemory2DContext(canvas);

    const presenter = new CanvasPresenter(canvas);
    presenter.present(new Uint32Array(160 * 144), 160, 144);

    expect(canvas.width).toBe(160);
    expect(canvas.height).toBe(144);
  });

  it('converts unsigned ARGB pixels and renders identical RGBA output to canvas', () => {
    const canvas = document.createElement('canvas');
    const ctx = attachMemory2DContext(canvas);
    const presenter = new CanvasPresenter(canvas);

    const width = 2;
    const height = 2;
    const buffer = new Uint32Array(width * height);
    // ARGB: A=255, R=51, G=102, B=204
    buffer[0] = 0xff3366cc;
    buffer[2] = 0xffffffff;

    presenter.present(buffer, width, height);

    const pixel0 = ctx.getImageData(0, 0, 1, 1).data;
    expect(pixel0[0]).toBe(51);
    expect(pixel0[1]).toBe(102);
    expect(pixel0[2]).toBe(204);
    expect(pixel0[3]).toBe(255);

    // Check scanline modulation on odd row (y = 1)
    presenter.present(buffer, width, height, { enableScanlines: true });
    const pixelOdd = ctx.getImageData(0, 1, 1, 1).data;
    expect(pixelOdd[0]).toBe(Math.round(255 * 0.88));
    expect(pixelOdd[3]).toBe(255);
  });

  it('presents a 160x144 MotionFramebuffer end-to-end', () => {
    const fb = new MotionFramebuffer();
    fb.clear(0xff0a0d12);
    fb.drawJoint(80, 72, 0xffffffff);

    const canvas = document.createElement('canvas');
    const ctx = attachMemory2DContext(canvas);
    const presenter = new CanvasPresenter(canvas);
    presenter.present(fb.getBuffer(), fb.width, fb.height);

    const centerPixel = ctx.getImageData(80, 72, 1, 1).data;
    expect(Array.from(centerPixel)).toEqual([255, 255, 255, 255]);
  });
});

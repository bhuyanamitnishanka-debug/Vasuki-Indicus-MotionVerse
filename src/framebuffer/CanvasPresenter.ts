/**
 * Vasuki-Indicus MotionVerse | Decoupled HTML5 Canvas Presenter
 * Validates buffer dimensions, auto-resizes target canvas, and unpacks
 * 32-bit ARGB pixels using unsigned bit-shifts (>>>) for RGBA8888 scanout.
 */

export interface PresentOptions {
  enableScanlines?: boolean;
}

export class CanvasPresenter {
  constructor(private readonly canvas: HTMLCanvasElement) {}

  public present(
    buffer: Uint32Array,
    width: number,
    height: number,
    options?: PresentOptions
  ): void {
    this.validateDimensions(buffer, width, height);

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D context unavailable');
    }

    const imageData = ctx.createImageData(width, height);
    const output = imageData.data;
    const scanlines = Boolean(options?.enableScanlines);

    for (let i = 0; i < buffer.length; i++) {
      const pixel = buffer[i];
      const py = Math.floor(i / width);
      const scanFactor = scanlines && (py & 1) === 1 ? 0.88 : 1.0;

      const o = i * 4;
      output[o] = Math.round(((pixel >>> 16) & 0xff) * scanFactor);
      output[o + 1] = Math.round(((pixel >>> 8) & 0xff) * scanFactor);
      output[o + 2] = Math.round((pixel & 0xff) * scanFactor);
      output[o + 3] = (pixel >>> 24) & 0xff;
    }

    ctx.putImageData(imageData, 0, 0);
  }

  private validateDimensions(buffer: Uint32Array, width: number, height: number): void {
    if (width <= 0) {
      throw new Error('Invalid width');
    }
    if (height <= 0) {
      throw new Error('Invalid height');
    }
    if (buffer.length !== width * height) {
      throw new Error(
        `Buffer size mismatch. Expected ${width * height}, Got ${buffer.length}`
      );
    }
  }
}

"use client";

import {
  ProcessorWrapper,
  type TrackTransformerDestroyOptions,
  type VideoTrackTransformer,
  type VideoTransformerInitOptions,
} from "@livekit/track-processors";

export type LiveVisualMode = "original" | "warm" | "cinema" | "dreamy" | "cartoon";
export type LiveVisualDecor = "none" | "flowers" | "hearts" | "sparkles";
export type LiveVisualOptions = { mode: LiveVisualMode; decor: LiveVisualDecor };
export type LiveVisualProcessor = ProcessorWrapper<LiveVisualOptions, LiveVisualTransformer>;

const FILTERS: Record<LiveVisualMode, string> = {
  original: "none",
  warm: "sepia(.16) saturate(1.22) brightness(1.05)",
  cinema: "contrast(1.16) saturate(.82) brightness(.94)",
  dreamy: "brightness(1.12) saturate(1.12) blur(.25px)",
  cartoon: "saturate(1.55) contrast(1.3) brightness(1.04)",
};

const DECORATIONS: Record<LiveVisualDecor, string[]> = {
  none: [],
  flowers: ["🌸", "🌼", "🌷", "✿"],
  hearts: ["💗", "♡", "💕", "♥"],
  sparkles: ["✦", "✨", "⭐", "✧"],
};

class LiveVisualTransformer implements VideoTrackTransformer<LiveVisualOptions> {
  transformer?: TransformStream;
  private canvas?: OffscreenCanvas | HTMLCanvasElement;
  private cartoonCanvas?: OffscreenCanvas | HTMLCanvasElement;
  private options: LiveVisualOptions = { mode: "original", decor: "none" };

  async init({ outputCanvas }: VideoTransformerInitOptions): Promise<void> {
    this.canvas = outputCanvas;
    if (typeof OffscreenCanvas !== "undefined") {
      this.cartoonCanvas = new OffscreenCanvas(480, 270);
    } else if (typeof document !== "undefined") {
      const cartoonCanvas = document.createElement("canvas");
      cartoonCanvas.width = 480;
      cartoonCanvas.height = 270;
      this.cartoonCanvas = cartoonCanvas;
    }
    this.transformer = new TransformStream<VideoFrame, VideoFrame>({
      transform: (frame, controller) => this.transform(frame, controller),
    });
  }

  async restart(options: VideoTransformerInitOptions): Promise<void> {
    await this.destroy({ willProcessorRestart: true });
    await this.init(options);
  }

  async destroy(_options?: TrackTransformerDestroyOptions): Promise<void> {
    this.canvas = undefined;
    this.cartoonCanvas = undefined;
    this.transformer = undefined;
  }

  update(options: LiveVisualOptions): void {
    this.options = { ...options };
  }

  transform(frame: VideoFrame, controller: TransformStreamDefaultController): void {
    const canvas = this.canvas;
    const context = canvas?.getContext("2d") as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null
      | undefined;

    if (!canvas || !context) {
      controller.enqueue(frame);
      return;
    }

    const width = frame.displayWidth || frame.codedWidth;
    const height = frame.displayHeight || frame.codedHeight;
    if (!width || !height) {
      controller.enqueue(frame);
      return;
    }

    let output: VideoFrame | undefined;
    context.save();
    try {
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.clearRect(0, 0, width, height);
      if (this.options.mode === "cartoon" && this.cartoonCanvas) {
        const smallWidth = Math.min(480, width);
        const smallHeight = Math.max(1, Math.round(height * smallWidth / width));
        if (this.cartoonCanvas.width !== smallWidth) this.cartoonCanvas.width = smallWidth;
        if (this.cartoonCanvas.height !== smallHeight) this.cartoonCanvas.height = smallHeight;
        const smallContext = this.cartoonCanvas.getContext("2d") as
          | CanvasRenderingContext2D
          | OffscreenCanvasRenderingContext2D
          | null;
        if (!smallContext) throw new Error("Cartoon canvas is unavailable.");
        smallContext.drawImage(frame, 0, 0, smallWidth, smallHeight);
        const pixels = smallContext.getImageData(0, 0, smallWidth, smallHeight);
        const data = pixels.data;
        const luminance = (index: number) => data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114;
        for (let y = 0; y < smallHeight; y += 1) {
          for (let x = 0; x < smallWidth; x += 1) {
            const index = (y * smallWidth + x) * 4;
            const here = luminance(index);
            const right = x + 1 < smallWidth ? luminance(index + 4) : here;
            const below = y + 1 < smallHeight ? luminance(index + smallWidth * 4) : here;
            const edge = Math.abs(here - right) + Math.abs(here - below) > 62;
            if (edge) {
              data[index] = 24;
              data[index + 1] = 27;
              data[index + 2] = 38;
            } else {
              data[index] = Math.min(255, Math.round(data[index] / 51) * 51);
              data[index + 1] = Math.min(255, Math.round(data[index + 1] / 51) * 51);
              data[index + 2] = Math.min(255, Math.round(data[index + 2] / 51) * 51);
            }
          }
        }
        smallContext.putImageData(pixels, 0, 0);
        context.imageSmoothingEnabled = true;
        context.drawImage(this.cartoonCanvas, 0, 0, width, height);
      } else {
        context.filter = FILTERS[this.options.mode];
        context.drawImage(frame, 0, 0, width, height);
        context.filter = "none";
      }

      const symbols = DECORATIONS[this.options.decor];
      if (symbols.length) {
        const fontSize = Math.max(24, Math.round(width * 0.055));
        const positions = [
          { x: width * 0.08, y: height * 0.12, align: "left" as const },
          { x: width * 0.92, y: height * 0.12, align: "right" as const },
          { x: width * 0.08, y: height * 0.88, align: "left" as const },
          { x: width * 0.92, y: height * 0.88, align: "right" as const },
        ];
        context.font = `${fontSize}px sans-serif`;
        context.textBaseline = "middle";
        context.shadowColor = "rgba(0, 0, 0, 0.45)";
        context.shadowBlur = Math.max(3, fontSize * 0.16);
        symbols.forEach((symbol, index) => {
          const position = positions[index];
          context.textAlign = position.align;
          context.fillText(symbol, position.x, position.y);
        });
      }

      output = new VideoFrame(canvas, {
        timestamp: frame.timestamp,
        ...(typeof frame.duration === "number" ? { duration: frame.duration } : {}),
      });
      controller.enqueue(output);
      output = undefined;
      frame.close();
    } catch {
      output?.close();
      controller.enqueue(frame);
    } finally {
      context.restore();
    }
  }
}

export function createLiveVisualProcessor(): LiveVisualProcessor | null {
  if (!ProcessorWrapper.isSupported) return null;
  return new ProcessorWrapper<LiveVisualOptions, LiveVisualTransformer>(
    new LiveVisualTransformer(),
    "blin9-live-visual",
    { maxFps: 24 },
  );
}

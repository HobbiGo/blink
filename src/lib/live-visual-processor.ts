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
  private options: LiveVisualOptions = { mode: "original", decor: "none" };

  async init({ outputCanvas }: VideoTransformerInitOptions): Promise<void> {
    this.canvas = outputCanvas;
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
      context.filter = FILTERS[this.options.mode];
      context.drawImage(frame, 0, 0, width, height);
      context.filter = "none";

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

"use client";

import { useEffect, useRef, useState } from "react";

type Renderer = {
  slideCount: number;
  load(source: Blob | ArrayBuffer | Uint8Array, onProgress?: (progress: number, message: string) => void): Promise<void>;
  renderSlide(index: number, canvas: HTMLCanvasElement, width?: number): Promise<void>;
  destroy(): void;
};

type Props = {
  src: string;
  page: number;
  onSlideCount: (count: number) => void;
};

export default function PptxSlideViewer({ src, page, onSlideCount }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const generationRef = useRef(0);
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState("Loading PowerPoint…");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const generation = ++generationRef.current;
    setLoaded(false);
    setError("");
    setStatus("Loading private presentation…");
    rendererRef.current?.destroy();
    rendererRef.current = null;

    async function loadPresentation() {
      try {
        const response = await fetch(src, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!response.ok) throw new Error("Unable to read this presentation from the meeting.");
        const file = await response.blob();
        const library = await import("pptx-browser");
        const renderer = new library.PptxRenderer();
        await renderer.load(file, (progress, message) => {
          if (active) setStatus(message || `Preparing slides… ${Math.round(progress * 100)}%`);
        });
        if (!active || generation !== generationRef.current) {
          renderer.destroy();
          return;
        }
        rendererRef.current = renderer;
        onSlideCount(renderer.slideCount);
        setStatus("");
        setLoaded(true);
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "PowerPoint could not be rendered.");
      }
    }

    void loadPresentation();
    return () => {
      active = false;
      rendererRef.current?.destroy();
      rendererRef.current = null;
    };
  }, [src, onSlideCount]);

  useEffect(() => {
    if (!loaded || !rendererRef.current || !canvasRef.current) return;
    let active = true;
    const renderer = rendererRef.current;
    setError("");
    void renderer.renderSlide(Math.max(0, page - 1), canvasRef.current, 1440)
      .then(() => {
        if (active) setStatus("");
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "This slide could not be rendered.");
      });
    return () => {
      active = false;
    };
  }, [loaded, page]);

  return (
    <div className="meet-pptx-viewer">
      {status && <p className="meet-pptx-status" role="status">{status}</p>}
      {error && <p className="meet-pptx-error" role="alert">{error}</p>}
      <canvas ref={canvasRef} aria-label={`PowerPoint slide ${page}`} />
    </div>
  );
}

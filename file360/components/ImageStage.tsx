"use client";

import { useEffect, useRef, useState } from "react";
import { renderPreview, type PreviewSource } from "@/src/engines/images";
import { moveRect, rectFromPoints, resizeRect, type Corner, type Rect, type Rotation } from "@/src/lib/image-tools";

export type StageTool = "view" | "crop" | "redact";

type Props = {
  source: PreviewSource;
  rotate: Rotation;
  flip: boolean;
  tool: StageTool;
  crop?: Rect;
  /** Proporção travada do recorte, em unidades normalizadas. */
  cropRatio?: number;
  redactions: Rect[];
  label: string;
  onCrop: (rect: Rect) => void;
  onRedact: (rect: Rect) => void;
};

type Gesture =
  | { kind: "move"; startX: number; startY: number; origin: Rect }
  | { kind: "resize"; corner: Corner; startX: number; startY: number; origin: Rect }
  | { kind: "draw"; startX: number; startY: number };

const CORNERS: Record<Corner, string> = { nw: "superior esquerdo", ne: "superior direito", sw: "inferior esquerdo", se: "inferior direito" };
const percent = (value: number) => `${value * 100}%`;
const place = (rect: Rect) => ({ left: percent(rect.x), top: percent(rect.y), width: percent(rect.width), height: percent(rect.height) });

/**
 * Prévia interativa. O canvas mostra a imagem já girada e espelhada, e a camada
 * de gestos tem exatamente o tamanho dele: coordenada na tela = coordenada na
 * imagem, sem faixas vazias no meio.
 */
export function ImageStage({ source, rotate, flip, tool, crop, cropRatio, redactions, label, onCrop, onRedact }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [draft, setDraft] = useState<Rect | null>(null);

  useEffect(() => {
    if (canvasRef.current) renderPreview(canvasRef.current, source, rotate, flip);
  }, [source, rotate, flip]);

  const point = (event: React.PointerEvent) => {
    const box = layerRef.current!.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  };

  const begin = (event: React.PointerEvent, next: (x: number, y: number) => Gesture) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const { x, y } = point(event);
    gesture.current = next(x, y);
    layerRef.current!.setPointerCapture(event.pointerId);
  };

  const startResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    const corner = event.currentTarget.dataset.corner as Corner;
    if (crop) begin(event, (startX, startY) => ({ kind: "resize", corner, startX, startY, origin: crop }));
  };

  const track = (event: React.PointerEvent) => {
    const active = gesture.current;
    if (!active) return;
    const { x, y } = point(event);
    if (active.kind === "draw") setDraft(rectFromPoints(active.startX, active.startY, x, y));
    else if (active.kind === "move") onCrop(moveRect(active.origin, x - active.startX, y - active.startY));
    else onCrop(resizeRect(active.origin, active.corner, x - active.startX, y - active.startY, cropRatio));
  };

  const finish = (event: React.PointerEvent) => {
    const active = gesture.current;
    gesture.current = null;
    if (active?.kind !== "draw") return;
    const { x, y } = point(event);
    const rect = rectFromPoints(active.startX, active.startY, x, y);
    setDraft(null);
    // Toque sem arrastar não cria uma tarja invisível.
    if (rect.width > 0.005 && rect.height > 0.005) onRedact(rect);
  };

  const nudge = (event: React.KeyboardEvent, apply: (dx: number, dy: number) => void) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    event.stopPropagation();
    apply(...move);
  };

  return (
    <div className="stage">
      <canvas ref={canvasRef} role="img" aria-label={label} />
      <div
        ref={layerRef}
        className={`stage-layer is-${tool}`}
        onPointerDown={(event) => { if (tool === "redact") begin(event, (startX, startY) => ({ kind: "draw", startX, startY })); }}
        onPointerMove={track}
        onPointerUp={finish}
        onPointerCancel={() => { gesture.current = null; setDraft(null); }}
      >
        {[...redactions, ...(draft ? [draft] : [])].map((rect, index) => <div className="redaction" key={index} style={place(rect)} />)}
        {crop && (
          <div
            className={`crop-box ${tool === "crop" ? "is-editing" : ""}`}
            style={place(crop)}
            {...(tool === "crop" ? {
              tabIndex: 0,
              role: "group",
              "aria-label": "Área de recorte. Use as setas para mover.",
              onPointerDown: (event: React.PointerEvent) => begin(event, (startX, startY) => ({ kind: "move", startX, startY, origin: crop })),
              onKeyDown: (event: React.KeyboardEvent) => nudge(event, (dx, dy) => onCrop(moveRect(crop, dx, dy))),
            } : {})}
          >
            {tool === "crop" && (Object.keys(CORNERS) as Corner[]).map((corner) => (
              <button
                key={corner}
                type="button"
                data-corner={corner}
                className={`crop-handle ${corner}`}
                aria-label={`Ajustar canto ${CORNERS[corner]} com as setas`}
                onPointerDown={startResize}
                onKeyDown={(event) => nudge(event, (dx, dy) => onCrop(resizeRect(crop, corner, dx, dy, cropRatio)))}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, type RefObject } from 'react';
import { drawFrame, getVideoElement, syncVideo } from './render';
import { layoutClips, type MediaAsset, type TimelineState } from './model';

export const PREVIEW_WIDTH = 1280;
export const PREVIEW_HEIGHT = 720;

interface PreviewStageProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  timeline: TimelineState;
  assets: MediaAsset[];
  time: number;
  playing: boolean;
}

export function PreviewStage({ canvasRef, timeline, assets, time, playing }: PreviewStageProps) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawFrame(ctx, { timeline, assets, time, width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT });
  }, [canvasRef, timeline, assets, time]);

  useEffect(() => {
    const laid = layoutClips(timeline.clips);
    const active = laid.find((item) => time >= item.start && time < item.start + item.duration);
    const activeAsset = active ? assets.find((asset) => asset.id === active.clip.assetId) : undefined;

    for (const asset of assets) {
      if (asset.kind !== 'video') continue;
      const element = getVideoElement(asset.url);
      if (active && activeAsset?.id === asset.id) {
        const sourceTime = active.clip.trimStart + (time - active.start) * active.clip.speed;
        syncVideo(element, sourceTime, playing, active.clip.speed);
      } else if (!element.paused) {
        element.pause();
      }
    }
  }, [time, playing, timeline.clips, assets]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const laid = layoutClips(timeline.clips);
    const active = laid.find((item) => time >= item.start && time < item.start + item.duration);
    const asset = active ? assets.find((item) => item.id === active.clip.assetId) : undefined;
    if (!asset || asset.kind !== 'video') return;
    const element = getVideoElement(asset.url);
    const redraw = () => {
      drawFrame(ctx, { timeline, assets, time, width: PREVIEW_WIDTH, height: PREVIEW_HEIGHT });
    };
    element.addEventListener('seeked', redraw);
    element.addEventListener('loadeddata', redraw);
    return () => {
      element.removeEventListener('seeked', redraw);
      element.removeEventListener('loadeddata', redraw);
    };
  }, [canvasRef, timeline, assets, time]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-background">
      <canvas
        ref={canvasRef}
        width={PREVIEW_WIDTH}
        height={PREVIEW_HEIGHT}
        className="block aspect-video w-full"
      />
      <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-border/60" />
    </div>
  );
}

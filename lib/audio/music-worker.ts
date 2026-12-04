// Renders music tracks off the main thread so the UI (and the wheel) stay smooth.
import { renderTrack, type TrackName } from "./music-synth";

const scope = self as unknown as { onmessage: ((e: MessageEvent) => void) | null; postMessage(message: unknown, transfer: Transferable[]): void };

scope.onmessage = (e: MessageEvent<{ name: TrackName; sampleRate: number }>) => {
  const { name, sampleRate } = e.data;
  const track = renderTrack(name, sampleRate);
  scope.postMessage({ name, ...track }, [track.samples.buffer]);
};

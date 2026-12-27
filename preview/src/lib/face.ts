// Watches the camera for one face looking at the screen. Runs in the browser with MediaPipe,
// so no frame leaves the device. If the model can't load, the check reports "off" and flags nothing.
import type { FaceLandmarker } from "@mediapipe/tasks-vision";

export type FaceState = "loading" | "ok" | "away" | "missing" | "crowd" | "off";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const MODEL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const EVERY = 700; // ms between looks
const HOLD = 4000; // a state has to last this long before it counts, so blinks and glances don't

type P = { x: number; y: number };

/** Where the nose sits between the two sides of the face: about 0.5 facing the screen, near 0 or 1 turned away. */
export function facing(points: P[]): boolean {
  const nose = points[1], left = points[234], right = points[454], brow = points[10], chin = points[152];
  if (!nose || !left || !right || !brow || !chin) return true;
  const across = (nose.x - left.x) / (right.x - left.x || 1);
  const down = (nose.y - brow.y) / (chin.y - brow.y || 1);
  return across > 0.24 && across < 0.76 && down > 0.32 && down < 0.8;
}

export function classify(faces: P[][]): FaceState {
  if (faces.length === 0) return "missing";
  if (faces.length > 1) return "crowd";
  return facing(faces[0]) ? "ok" : "away";
}

export function watchFace(video: HTMLVideoElement, onState: (s: FaceState) => void) {
  let stopped = false;
  let timer = 0;
  let marker: FaceLandmarker | null = null;
  let shown: FaceState = "loading";
  let seen: FaceState = "loading";
  let since = 0;
  const show = (s: FaceState) => { if (s !== shown && !stopped) { shown = s; onState(s); } };

  const look = () => {
    if (stopped || !marker) return;
    try {
      if (video.readyState >= 2 && video.videoWidth > 0) {
        const now = performance.now();
        const s = classify(marker.detectForVideo(video, now).faceLandmarks);
        if (s !== seen) { seen = s; since = now; }
        if (s === "ok" || now - since >= HOLD) show(s);
      }
      timer = window.setTimeout(look, EVERY);
    } catch (e) {
      console.warn("Face check stopped:", e);
      show("off");
    }
  };

  (async () => {
    try {
      const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
      const files = await FilesetResolver.forVisionTasks(WASM);
      const m = await FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: "VIDEO", numFaces: 2 });
      if (stopped) return m.close();
      marker = m;
      look();
    } catch (e) {
      console.warn("Face check unavailable:", e);
      show("off");
    }
  })();

  return () => { stopped = true; clearTimeout(timer); marker?.close(); marker = null; };
}

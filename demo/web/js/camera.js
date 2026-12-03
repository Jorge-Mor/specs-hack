// The one camera the demo looks through. The look stage and the mirror
// share its stream, so the camera you pick is the camera both use, and it
// switches off when neither needs it.

const STORE_KEY = "dress.camera";

let stream = null;
let opening = null;
let chosen = localStorage.getItem(STORE_KEY) || "";
const users = new Set();
const listeners = new Set();

function constraints(deviceId) {
  return {
    audio: false,
    video: {
      width: { ideal: 1920 },
      height: { ideal: 1080 },
      ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }),
    },
  };
}

async function openStream() {
  try {
    return await navigator.mediaDevices.getUserMedia(constraints(chosen));
  } catch (err) {
    // The remembered camera was unplugged: fall back to the default one.
    if (chosen && (err?.name === "OverconstrainedError" || err?.name === "NotFoundError")) {
      chosen = "";
      localStorage.removeItem(STORE_KEY);
      return navigator.mediaDevices.getUserMedia(constraints(""));
    }
    throw err;
  }
}

function stop() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

// What to tell someone when the camera won't open.
export function cameraError(err) {
  if (!navigator.mediaDevices?.getUserMedia) return "This browser can't open a camera here. Use http://localhost or https.";
  if (err?.name === "NotAllowedError") return "The camera is blocked. Allow it for this page in the browser's address bar, then try again.";
  if (err?.name === "NotFoundError") return "No camera found. Plug one in, or use a photo instead.";
  if (err?.name === "NotReadableError") return "Another app is using the camera. Close it and try again.";
  return `The camera didn't open: ${err?.message ?? err}`;
}

export const camera = {
  // The live stream, opening the camera if nobody had it yet. `who` is any
  // value identifying the user; release it with the same value.
  async acquire(who) {
    users.add(who);
    try {
      if (!stream) stream = await (opening ??= openStream().finally(() => (opening = null)));
    } catch (err) {
      users.delete(who);
      throw err;
    }
    if (!users.has(who)) {
      // Released while the camera was still opening.
      if (!users.size) stop();
      throw new DOMException("released", "AbortError");
    }
    return stream;
  },

  release(who) {
    users.delete(who);
    if (!users.size && !opening) stop();
  },

  get active() {
    return !!stream;
  },

  // The id of the camera in use (or chosen), "" for the browser's default.
  get deviceId() {
    return stream?.getVideoTracks()[0]?.getSettings().deviceId ?? chosen;
  },

  // [{id, label}]; labels are empty until the camera has been allowed once.
  async devices() {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const all = await navigator.mediaDevices.enumerateDevices();
    return all.filter((d) => d.kind === "videoinput").map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` }));
  },

  // Switches every user to another camera and remembers it.
  async choose(deviceId) {
    if (deviceId === this.deviceId && stream) return;
    chosen = deviceId;
    if (deviceId) localStorage.setItem(STORE_KEY, deviceId);
    else localStorage.removeItem(STORE_KEY);
    if (!stream) return;
    const next = await openStream();
    stop();
    stream = next;
    for (const fn of listeners) fn(stream);
  },

  // fn(stream) runs when the camera was switched while in use.
  onSwitch(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  // "granted" | "prompt" | "denied" | "unknown": lets the page open the
  // camera without a click when it was allowed before.
  async permission() {
    try {
      return (await navigator.permissions.query({ name: "camera" })).state;
    } catch {
      return "unknown";
    }
  },
};

// The SPECS camera, shared: Look photographs what the wearer is looking at
// and the mirror photographs their reflection, and both read the one live
// texture requested here. Follows CLAD's /specs-camera: the request is made
// on first use (never in onAwake), Default_Color in the editor and the
// right colour camera on the glasses, at the smallest size that does the
// job, and a frame is only encoded once the camera has delivered one.
//
// Camera plus internet needs Snap's Transparent Permission on device: the
// wearer is asked at launch and the LED shows while the camera is in use.
// In Lens Studio's Preview the texture is whatever the simulated room's
// camera gives, which may be blank.
// Runs in SPECS 27 Preview (Lens Studio 5.25.0).

const cameraModule: CameraModule = require("LensStudio:CameraModule");

let live: Texture | null = null;
let delivered = false;

// The live camera texture. It updates in place, so it can sit on an Image.
export function liveCamera(): Texture {
  if (live) return live;
  const editor = global.deviceInfoSystem.isEditor();
  const request = CameraModule.createCameraRequest();
  request.cameraId = editor ? CameraModule.CameraId.Default_Color : CameraModule.CameraId.Right_Color;
  request.imageSmallerDimension = editor ? 352 : 756;
  live = cameraModule.requestCamera(request);
  const provider = live.control as CameraTextureProvider;
  // The listener also keeps the stream warm for anything reading it.
  provider.onNewFrame.add(() => {
    delivered = true;
  });
  return live;
}

// Resolves once the camera has delivered a frame, or after `timeout`
// seconds without one (the Preview's camera may never tick).
function firstFrame(script: BaseScriptComponent, timeout: number): Promise<void> {
  return new Promise((resolve) => {
    if (delivered) {
      resolve();
      return;
    }
    let waited = 0;
    const tick = script.createEvent("UpdateEvent");
    tick.bind(() => {
      waited += getDeltaTime();
      if (!delivered && waited < timeout) return;
      tick.enabled = false;
      resolve();
    });
  });
}

// What the camera sees now, as a JPEG data URI. Preview's camera shows
// nothing worth recognising, so in the editor `rehearsal`, when given, is
// photographed in its place. On the glasses it is ignored.
export async function cameraPhoto(script: BaseScriptComponent, rehearsal?: Texture): Promise<string> {
  const standIn = !!rehearsal && global.deviceInfoSystem.isEditor();
  const texture = standIn ? rehearsal : liveCamera();
  if (!standIn) await firstFrame(script, 1.5);
  return new Promise((resolve, reject) =>
    Base64.encodeTextureAsync(
      texture,
      (b64) => resolve("data:image/jpeg;base64," + b64),
      () => reject(new Error("The camera image couldn't be read.")),
      CompressionQuality.HighQuality,
      EncodingType.Jpg,
    ),
  );
}

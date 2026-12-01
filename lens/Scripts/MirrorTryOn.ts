// The mirror on SPECS: stand in front of a real mirror, pinch "Take photo",
// and the glass shows you wearing the dress whose label you opened. The
// SPECS camera takes the photo of your reflection; the backend sends it and
// the dress to FASHN's virtual try-on (demo/README.md, "Try it on").
//
// On device the photo is a still capture (CameraModule.CaptureSession,
// JPEG). In Lens Studio Preview there are no physical cameras, so it
// encodes the Preview's camera texture instead. The live glass shows what
// the camera sees until the photo is taken. Camera plus internet needs
// Snap's Transparent Permission prompt on device (the LED shows while the
// camera is in use). Runs in SPECS 27 Preview (Lens Studio 5.25.0).
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { CheckoutClient, TryOnResult } from "./CheckoutClient";

type State = "live" | "fitting" | "result" | "error";

@component
export class MirrorTryOn extends BaseScriptComponent {
  @input client: CheckoutClient;
  @input
  @hint("Root of the mirror; disabled until the wearer asks to try a dress on")
  panel: SceneObject;
  @input
  @hint("Landscape quad: what the camera sees, until the photo is taken")
  liveGlass: RenderMeshVisual;
  @input
  @hint("Portrait (2:3) quad: the try-on photo")
  resultGlass: RenderMeshVisual;
  @input titleText: Text;
  @input bodyText: Text;
  @input photoButton: Interactable;
  @input photoText: Text;
  @input closeButton: Interactable;

  private cameraModule: CameraModule = require("LensStudio:CameraModule");
  private liveTexture: Texture | null = null;
  private capture: CameraModule.CaptureSession | null = null;
  private state: State = "live";
  private dressId = "";
  private dressName = "";
  private seq = 0;

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => {
      this.photoButton.onTriggerEnd.add(() => this.primary());
      this.closeButton.onTriggerEnd.add(() => this.close());
      this.panel.enabled = false;
    });
  }

  // Opens the mirror for one dress, a metre ahead where the wearer looks.
  // The label steps aside: the glasses' field of view fits one at a time.
  open(dressId: string, dressName: string, camera: SceneObject) {
    this.dressId = dressId;
    this.dressName = dressName;
    const cam = camera.getTransform();
    const look = cam.back;
    const fwd = new vec3(look.x, 0, look.z).normalize();
    const pos = cam.getWorldPosition().add(fwd.uniformScale(100)).add(new vec3(0, -4, 0));
    const t = this.panel.getTransform();
    t.setWorldPosition(pos);
    t.setWorldRotation(quat.lookAt(fwd.uniformScale(-1), vec3.up()));
    this.panel.enabled = true;
    this.startCamera();
    this.goLive();
  }

  close() {
    this.seq++;
    this.panel.enabled = false;
    if (this.capture) {
      this.capture.stop();
      this.capture = null;
    }
  }

  private startCamera() {
    if (!this.liveTexture) {
      const request = CameraModule.createCameraRequest();
      request.cameraId = CameraModule.CameraId.Default_Color;
      this.liveTexture = this.cameraModule.requestCamera(request);
      this.liveGlass.mainMaterial.mainPass.baseTex = this.liveTexture;
    }
    if (this.capture) return;
    // A still-capture session on the world-facing colour camera, JPEG.
    try {
      const cams = this.cameraModule.getCameras();
      const cam = cams.find((c) => c.type === CameraModule.CameraType.Rgb && c.facing !== CameraModule.CameraFacing.User);
      if (!cam) return; // Preview: no physical cameras
      const stream = cam
        .getStreams()
        .filter((s) => s.operation === CameraModule.Operation.Capture && s.imageFormat === CameraModule.ImageFormat.Jpeg)
        .sort((a, b) => Math.abs(a.height - 1296) - Math.abs(b.height - 1296))[0];
      if (!stream) return;
      const config = new CameraModule.StreamConfig();
      config.stream = stream;
      const session = this.cameraModule.createCaptureSession();
      if (session.start(config) === CameraModule.Result.Success) this.capture = session;
      else print("MirrorTryOn: capture session didn't start");
    } catch (e) {
      print(`MirrorTryOn: no still capture (${e}); using the camera texture`);
    }
  }

  private goLive() {
    this.state = "live";
    this.liveGlass.getSceneObject().enabled = true;
    this.resultGlass.getSceneObject().enabled = false;
    this.titleText.text = this.dressName;
    this.bodyText.text = "Stand in front of a mirror so it shows you from head to knees, then pinch Take photo.";
    this.photoText.text = "Take photo";
    this.photoButton.getSceneObject().enabled = true;
  }

  private primary() {
    if (this.state === "live") this.takePhoto();
    else if (this.state === "result" || this.state === "error") this.goLive();
  }

  private photo(): Promise<string> {
    if (this.capture) {
      return this.capture.capture().then((frame) => {
        if (!frame.imageData) throw new Error("the camera returned no image");
        return "data:image/jpeg;base64," + Base64.encode(frame.imageData);
      });
    }
    return new Promise((resolve, reject) =>
      Base64.encodeTextureAsync(
        this.liveTexture!,
        (b64) => resolve("data:image/jpeg;base64," + b64),
        () => reject(new Error("couldn't encode the camera image")),
        CompressionQuality.HighQuality,
        EncodingType.Jpg,
      ),
    );
  }

  private async takePhoto() {
    const seq = ++this.seq;
    this.state = "fitting";
    this.photoButton.getSceneObject().enabled = false;
    this.bodyText.text = `Fitting the ${this.dressName}… usually 15 s, up to a minute.`;
    let out: TryOnResult;
    try {
      out = await this.client.tryOn(this.dressId, await this.photo());
    } catch (e) {
      out = { status: "failed", message: `${e}` };
    }
    if (seq !== this.seq) return; // closed meanwhile
    if (out.status === "done" && out.image) {
      const b64 = out.image.substring(out.image.indexOf(",") + 1);
      Base64.decodeTextureAsync(
        b64,
        (tex) => {
          if (seq !== this.seq) return;
          this.resultGlass.mainMaterial.mainPass.baseTex = tex;
          this.resultGlass.getSceneObject().enabled = true;
          this.liveGlass.getSceneObject().enabled = false;
          this.state = "result";
          this.titleText.text = `You, in the ${this.dressName}`;
          this.bodyText.text = "AI try-on by FASHN: a preview, not a fitting.";
          this.photoText.text = "Back to the mirror";
          this.photoButton.getSceneObject().enabled = true;
        },
        () => this.fail("The fitting came back, but its image couldn't be read."),
      );
      return;
    }
    this.fail(out.message || "The fitting didn't work. Try again.");
  }

  private fail(message: string) {
    this.state = "error";
    this.bodyText.text = message;
    this.photoText.text = "Try again";
    this.photoButton.getSceneObject().enabled = true;
  }
}

// The mirror on SPECS: stand in front of a real mirror, pinch "Take photo",
// and the glass shows you wearing the garment whose label you opened. The
// SPECS camera takes the photo of your reflection; the backend sends it and
// the dress to FASHN's virtual try-on (demo/README.md, "Try it on").
//
// On device the photo is a still capture (CameraModule.CaptureSession,
// JPEG). In Lens Studio Preview there are no physical cameras, so it
// encodes the Preview's camera texture instead. The live glass shows what
// the camera sees until the photo is taken. Camera plus internet needs
// Snap's Transparent Permission prompt on device (the LED shows while the
// camera is in use).
//
// This is the logic only; the panel is DressMirrorUI, a UI Kit view.
// Runs in SPECS 27 Preview (Lens Studio 5.25.0).
import { CheckoutClient, TryOnResult } from "./CheckoutClient";
import { DressAudio } from "./DressAudio";
import { liveCamera } from "./DressCamera";
import { DressMirrorUI } from "./DressMirrorUI";
import { FOCAL_CM, poseAhead } from "./DressUI";

type State = "live" | "fitting" | "result" | "error";

@component
export class MirrorTryOn extends BaseScriptComponent {
  @input client: CheckoutClient;
  @input
  @hint("The mirror panel (MirrorFrame under Mirror)")
  ui: DressMirrorUI;

  private cameraModule: CameraModule = require("LensStudio:CameraModule");
  private liveTexture: Texture | null = null;
  private resultTexture: Texture | null = null;
  private capture: CameraModule.CaptureSession | null = null;
  private state: State = "live";
  private garmentId = "";
  private garmentName = "";
  private message = "";
  private seq = 0;

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => {
      this.ui.onAction.add(() => this.primary());
      this.ui.onClose.add(() => {
        DressAudio.play("PanelClose");
        this.close();
      });
    });
  }

  // Opens the mirror for one garment, at the focal distance where the
  // wearer looks. The label steps aside: the glasses' field of view fits
  // one panel at a time.
  open(garmentId: string, garmentName: string, camera: SceneObject) {
    this.garmentId = garmentId;
    this.garmentName = garmentName;
    const pose = poseAhead(camera, FOCAL_CM, 6);
    this.startCamera();
    this.state = "live";
    this.render();
    DressAudio.play("PanelOpen");
    this.ui.show(pose.position, pose.rotation);
  }

  get isOpen(): boolean {
    return this.ui.isOpen;
  }

  close() {
    this.seq++;
    this.ui.hide();
    if (this.capture) {
      this.capture.stop();
      this.capture = null;
    }
  }

  private startCamera() {
    if (!this.liveTexture) this.liveTexture = liveCamera();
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

  private render() {
    const name = this.garmentName;
    switch (this.state) {
      case "live":
        this.ui.render({
          title: name,
          body: "Stand in front of a mirror that shows you from head to knees, then take the photo.",
          action: "Take photo",
          busy: false,
          glass: this.liveTexture,
        });
        break;
      case "fitting":
        this.ui.render({ title: name, body: `Fitting the ${name}. Usually 15 s, up to a minute.`, action: "", busy: true, glass: this.liveTexture });
        break;
      case "result":
        this.ui.render({ title: `You, in the ${name}`, body: "An AI try-on by FASHN: a preview, not a fitting.", action: "Back to the mirror", busy: false, glass: this.resultTexture });
        break;
      case "error":
        this.ui.render({ title: name, body: this.message, action: "Try again", busy: false, glass: this.liveTexture });
        break;
    }
  }

  private primary() {
    if (this.state === "live") this.takePhoto();
    else if (this.state === "result" || this.state === "error") {
      this.state = "live";
      this.render();
    }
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
    DressAudio.play("Shutter");
    this.render();
    let out: TryOnResult;
    try {
      out = await this.client.tryOn(this.garmentId, await this.photo());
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
          this.resultTexture = tex;
          this.state = "result";
          DressAudio.play("MirrorReveal");
          this.render();
        },
        () => this.fail("The fitting came back, but its image couldn't be read."),
      );
      return;
    }
    this.fail(out.message || "The fitting didn't work. Try again.");
  }

  private fail(message: string) {
    this.state = "error";
    this.message = message;
    DressAudio.play("OrderProblem");
    this.render();
  }
}

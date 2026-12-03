// Look: find what the wearer is looking at. They look at something to wear
// and pinch "Find it". Gemini, on the glasses, says what there is to wear
// in the camera's frame and where; if there is more than one thing the
// wearer steps through them and picks. The frame and that thing's box then
// go to the backend, which asks Google Vision what it is and reads the shop
// pages that sell it; the label opens on the best match, with the same
// try-on and checkout as a dress from the salon. The browser rehearsal's
// Look does the same from a webcam (demo/web/js/main.js).
//
// The glasses can't cut the garment out of the frame as the browser does,
// so the backend crops to the box. Without Gemini (no token, no answer) the
// box is the middle of the frame, where the wearer was looking.
//
// The photo leaves the glasses, so the panel says a look-up asks Google
// before the first one, and nothing is sent until "Find it" is pinched.
// Runs in SPECS 27 Preview (Lens Studio 5.25.0): Gemini for real on the
// rehearsal photo, the backend against a stand-in for Google Vision.
// Preview's own camera shows nothing to recognise.
import { CheckoutClient, Focus, IdentifyResult } from "./CheckoutClient";
import { DressAudio } from "./DressAudio";
import { cameraPhoto } from "./DressCamera";
import { SeenGarment, garmentsIn } from "./DressGemini";
import { DressLookUI } from "./DressLookUI";
import { LabelCheckout } from "./LabelCheckout";
import { MirrorTryOn } from "./MirrorTryOn";

// The middle half of the frame, taller than wide: a garment on a person.
const FOCUS: Focus = { x: 0.5, y: 0.5, w: 0.5, h: 0.7 };

const capitalised = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

@component
export class LookMode extends BaseScriptComponent {
  @input client: CheckoutClient;
  @input label: LabelCheckout;
  @input mirror: MirrorTryOn;
  @input
  @hint("Look's panel (LookFrame under LookPanel)")
  ui: DressLookUI;
  @input camera: SceneObject;
  @input
  @allowUndefined
  @hint("Photographed in place of the camera in Lens Studio's Preview, which has none; ignored on the glasses")
  rehearsalPhoto: Texture;

  private busy = false;
  // The frame being looked up, and what Gemini saw in it.
  private photo = "";
  private seen: SeenGarment[] = [];
  // Which of `seen` the panel is offering, or -1 when it offers none.
  private at = -1;

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => {
      this.ui.onFind.add(() => (this.at >= 0 ? this.lookUp(this.seen[this.at]) : this.capture()));
      this.ui.onOther.add(() => this.next());
      this.ui.render({
        heading: "Seen something to wear?",
        body: "Look at it and pinch Find it. Its picture goes to Google to find where it's sold.",
        action: "Find it",
        other: "",
        busy: false,
      });
    });
    // One panel at a time fits the view: Look's steps aside for the label
    // and the mirror.
    this.createEvent("UpdateEvent").bind(() => this.ui.setShown(!this.label.isOpen && !this.mirror.isOpen));
  }

  // Photographs what the wearer is looking at and asks Gemini what there is
  // to wear in it.
  private async capture() {
    if (this.busy) return;
    this.busy = true;
    DressAudio.play("LookCapture");
    this.ui.render({ heading: "Looking", body: "Picking out what there is to wear.", action: "", other: "", busy: true });
    let seen: SeenGarment[] | null = null;
    try {
      this.photo = await cameraPhoto(this, this.rehearsalPhoto);
      seen = await garmentsIn(this, this.photo);
    } catch (e) {
      this.busy = false;
      this.failed(`${e}`);
      return;
    }
    this.busy = false;
    if (seen === null) {
      this.lookUp(null);
    } else if (seen.length === 0) {
      DressAudio.play("NoMatch");
      this.ui.render({
        heading: "Nothing to wear there",
        body: "Gemini saw no clothes, shoes or bags. Look at something to wear and try again.",
        action: "Try again",
        other: "",
        busy: false,
      });
    } else if (seen.length === 1) {
      this.lookUp(seen[0]);
    } else {
      this.seen = seen;
      this.at = 0;
      this.offer();
    }
  }

  private offer() {
    this.ui.render({
      heading: capitalised(this.seen[this.at].name),
      body: `${this.at + 1} of ${this.seen.length} things to wear in view. Find this one, or see the next.`,
      action: "Find this",
      other: "Next",
      busy: false,
    });
  }

  private next() {
    if (this.busy || this.at < 0) return;
    this.at = (this.at + 1) % this.seen.length;
    this.offer();
  }

  private failed(message: string) {
    DressAudio.play("OrderProblem");
    this.ui.render({ heading: "That didn't work", body: message || "Try again.", action: "Try again", other: "", busy: false });
  }

  // Asks the backend where `garment` is sold; null looks up the middle of
  // the frame.
  private async lookUp(garment: SeenGarment | null) {
    if (this.busy) return;
    this.busy = true;
    this.at = -1;
    this.ui.render({
      heading: "Looking it up",
      body: garment ? `Asking where the ${garment.name} is sold. Up to 15 seconds.` : "Asking what it is and where it's sold. Up to 15 seconds.",
      action: "",
      other: "",
      busy: true,
    });
    let out: IdentifyResult;
    try {
      out = await this.client.identify(this.photo, garment ? garment.focus : FOCUS);
    } catch (e) {
      out = { status: "failed", message: `${e}` };
    }
    if (out.status === "found" && out.items && out.items.length > 0) {
      const image = await this.client.productImage(out.items[0].id);
      DressAudio.play("MatchFound");
      this.label.openFound(out.items, this.camera, image);
      const n = out.items.length;
      this.ui.render({
        heading: out.items[0].match === "exact" ? "Found it" : "Found something close",
        body: n > 1 ? `${n} matches. Its label is in front of you.` : "Its label is in front of you.",
        action: "Find another",
        other: "",
        busy: false,
      });
    } else if (out.status === "none") {
      DressAudio.play("NoMatch");
      const guess = out.guess ? `Google's guess is "${out.guess}", but no shop page shows it.` : "No shop page shows this.";
      this.ui.render({
        heading: "No match online",
        body: garment ? `No shop page shows this ${garment.name}.` : guess,
        action: "Try again",
        other: "",
        busy: false,
      });
    } else if (out.status === "unavailable" && garment) {
      // The server has no Google Vision key, so it can't say where the
      // thing is sold; Gemini has at least said what it is.
      DressAudio.play("NoMatch");
      this.ui.render({
        heading: capitalised(garment.name),
        body: "That is what Gemini sees. Finding where it's sold is switched off on the server.",
        action: "Try again",
        other: "",
        busy: false,
      });
    } else if (out.status === "unavailable") {
      DressAudio.play("OrderProblem");
      this.ui.render({ heading: "Recognition is off", body: out.message || "Try again.", action: "Try again", other: "", busy: false });
    } else {
      this.failed(out.message || "");
    }
    this.busy = false;
  }
}

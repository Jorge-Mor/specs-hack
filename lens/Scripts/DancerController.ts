// The person in the picture comes out of it.
//   painted  → she stands flat in her picture; under the pointer she looks
//              at you. Pinch her and pull.
//   leaning  → she swells out of the canvas as far as you have pulled; let
//              go early and she sinks back
//   stepping → past pullDistance she steps down to the floor in front of
//              her frame and grows to her real height
//   out      → she turns to face you and dances. Walk away and she walks
//              after you. Pinch her to stop or start the dancing.
//   returning→ pinch the nameplate and she goes back into the picture
//
// As an avatar (the avatar input) she is someone to dress instead: out of
// the picture she stands where she lands and looks at you. Pinch her and
// drag to move her across the floor (sideways, or up and down for further
// and nearer); sweep the ring at her feet to turn her round. Wardrobe puts
// clothes on her.
//
// She is a generated figure (SPECS image-to-3D from a generated picture),
// given a skeleton by lens/Models/rig_person.js. Its joints have no rotation
// at rest, so every pose below is plain angles about x (nod, swing forward
// and back), y (twist) and z (lean, raise sideways), in degrees. Without
// clips nothing is keyframed: standing, walking and dancing are sums of
// sines, which is why she can walk at any speed and change her mind mid-step.
//
// A figure can also carry Character Animation clips, put on it by
// lens/Models/animate_person.mjs, which Lens Studio imports into an
// AnimationPlayer. Name them in danceClips and walkClip and she dances them
// in turn and walks with the walk, played as fast as she is going; the
// script still poses her in the picture, stepping out, standing, backing
// off and going back, and fades from one to the other. The clip's pose is
// read after the AnimationPlayer has run, so everything here happens in
// LateUpdate.
//
// The floor is taken to be floorBelowEyes under where the wearer's head was
// when the Lens started. Runs in SPECS 27 Preview (Lens Studio 5.25.0).
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { InteractorEvent } from "InteractionKit.lspkg/Core/Interactor/InteractorEvent";
import { DressAudio } from "./DressAudio";

export type DancerState = "painted" | "leaning" | "stepping" | "out" | "returning";
type Pose = { [joint: string]: [number, number, number] };

const JOINTS = [
  "Hips", "Spine", "Chest", "Neck", "Head",
  "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand",
  "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot",
];
const DEG = Math.PI / 180;
const X = new vec3(1, 0, 0);
const Y = new vec3(0, 1, 0);
const Z = new vec3(0, 0, 1);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
// The shortest way round from one heading to another, in radians.
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

// How thin she is while she is a picture.
const FLAT = 0.02;
const STEP_OUT_SECONDS = 2.2;
const RETURN_SECONDS = 1.4;
// How long a change between the script's pose and a clip, or between two
// clips, takes.
const FADE_SECONDS = 0.4;
const WALK_SPEED = 85; // cm/s at her real height
const BACK_SPEED = 45;
const TURN_SPEED = 220 * DEG; // rad/s
// Closer than this to the wearer she steps back, until she is this far.
const TOO_CLOSE = 85;
const ROOM_ENOUGH = 115;
// The turning ring's radius, in cm: its near edge follows the hand.
const RING_RADIUS = 36;

// Standing: breathing, and her weight drifting from foot to foot. Her arms
// are already let down by the stance (see findStance).
function standing(t: number, out: Pose) {
  const breath = Math.sin(t * 1.5);
  out.Spine = [0.8 * breath, 0, 0];
  out.Chest = [0.9 * breath, 0, 0];
  out.Hips = [0, 0, 1.2 * Math.sin(t * 0.6)];
  out.LeftArm = [2, 0, breath];
  out.RightArm = [2, 0, -breath];
  out.LeftForeArm = [-6, 0, 0];
  out.RightForeArm = [-6, 0, 0];
}

// Walking, one stride per 2π of phase: each thigh swings, its knee folds
// while the foot is in the air, and the arms and spine swing against the legs.
function walking(phase: number, out: Pose) {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const fold = (lift: number) => 8 + 40 * Math.pow(Math.max(0, lift), 1.5);
  out.LeftUpLeg = [-25 * s - 5, 0, 0];
  out.RightUpLeg = [25 * s - 5, 0, 0];
  out.LeftLeg = [fold(c), 0, 0];
  out.RightLeg = [fold(-c), 0, 0];
  out.LeftFoot = [-8 * c, 0, 0];
  out.RightFoot = [8 * c, 0, 0];
  out.Hips = [3, -5 * s, 0];
  out.Spine = [2, 7 * s, 0];
  out.Chest = [0, 4 * s, 0];
  out.LeftArm = [22 * s, 0, 0];
  out.RightArm = [-22 * s, 0, 0];
  out.LeftForeArm = [-14 - 8 * s, 0, 0];
  out.RightForeArm = [-14 + 8 * s, 0, 0];
}

// Dancing, in beats: she sways from foot to foot every two beats, bounces on
// each beat, and the arm on the side she sways to goes up.
function dancing(beat: number, out: Pose) {
  const sway = Math.sin(Math.PI * beat * 0.5);
  const bounce = 0.5 - 0.5 * Math.cos(2 * Math.PI * beat);
  const left = Math.max(0, sway);
  const right = Math.max(0, -sway);
  const knee = 10 + 12 * bounce;
  out.Hips = [0, 8 * sway, 6 * sway];
  out.Spine = [2, 10 * sway, -5 * sway];
  out.Chest = [0, 6 * sway, -3 * sway];
  out.Neck = [0, -6 * sway, 0];
  out.Head = [4 * bounce - 2, -8 * sway, 4 * sway];
  // The leg she isn't standing on lifts its heel.
  out.LeftUpLeg = [-knee * 0.5 - 10 * right, 0, 4 * sway];
  out.RightUpLeg = [-knee * 0.5 - 10 * left, 0, 4 * sway];
  out.LeftLeg = [knee + 24 * right, 0, 0];
  out.RightLeg = [knee + 24 * left, 0, 0];
  out.LeftFoot = [-knee * 0.5, 0, 0];
  out.RightFoot = [-knee * 0.5, 0, 0];
  out.LeftArm = [-12 * bounce, 0, 20 + 75 * left];
  out.RightArm = [-12 * bounce, 0, -20 - 75 * right];
  out.LeftForeArm = [-20 * left, 0, -10 + 45 * left];
  out.RightForeArm = [-20 * right, 0, 10 - 45 * right];
  out.LeftHand = [0, 0, 10 * Math.sin(2 * Math.PI * beat)];
  out.RightHand = [0, 0, -10 * Math.sin(2 * Math.PI * beat)];
}

@component
export class DancerController extends BaseScriptComponent {
  @input
  @hint("Moved by this script: her feet are its origin")
  figure: SceneObject;
  @input
  @hint("Inside figure, holding the model: squashed flat while she is a picture")
  body: SceneObject;
  @input
  @hint("The imported figure; its joints are found under it by name")
  rig: SceneObject;
  @input
  @hint("Interactable + collider round her")
  hit: Interactable;
  @input
  @hint("Interactable on the nameplate: a pinch sends her back into the picture")
  resetButton: Interactable;
  @input camera: SceneObject;
  @input
  @hint("Where her feet are in the picture, and her size there (scale 1 = 1 m tall)")
  paintedAnchor: SceneObject;
  @input
  @hint("Pull distance in cm before she steps out")
  pullDistance: number = 20;
  @input
  @hint("Her height in cm once she is out")
  heightCm: number = 165;
  @input
  @hint("How far below the wearer's eyes the floor is, in cm")
  floorBelowEyes: number = 155;
  @input
  @hint("She walks after the wearer when further away than this, in cm")
  followBeyond: number = 280;
  @input
  @hint("…and stops this far from them, in cm")
  followTo: number = 190;
  @input
  @hint("Beats per minute she dances at")
  danceBpm: number = 84;
  @input
  @hint("Clips in her model she dances, one after another; none, and she dances by script")
  danceClips: string[];
  @input
  @hint("The clip in her model she walks after the wearer with; none, and she walks by script")
  walkClip: string = "";
  @input
  @hint("How far the walk clip's steps carry her in a second, as a share of her height: animate_person.mjs prints it")
  walkClipSpeed: number = 0.6;
  @input
  @hint("Out of the picture she stands to be dressed: a pinch-drag moves her, the ring turns her")
  avatar: boolean = false;
  @input
  @allowUndefined
  @hint("Ring at her feet with an Interactable and a collider: sweep it to turn her (avatar only)")
  turnRing: SceneObject;

  private state: DancerState = "painted";
  private joints: { [name: string]: Transform } = {};
  private pose: Pose = {};
  private scratch: [Pose, Pose, Pose] = [{}, {}, {}];
  private clock = 0;
  private stateT = 0;
  private grabStart: vec3 | null = null;
  private lean = 0;
  private leanVel = 0;
  private hovered = false;
  private wantsDance = true;
  private walkPhase = 0;
  private walkWeight = 0;
  private danceWeight = 0;
  private walkingNow = false;
  private backingNow = false;
  private heading = 0;
  private floorY = 0;
  private from = { pos: vec3.zero(), heading: 0, scale: 1 };
  // What turns the pose she was generated in into a relaxed stand: added to
  // every pose. stanceLift is how much taller that makes her, in model units.
  private stance: Pose = {};
  private stanceLift = 0;
  // The clips: the player in her model, the clip her pose comes from ("" while
  // the script poses her), and which dance is next.
  private player: AnimationPlayer | null = null;
  private clipNow = "";
  private danceIndex = 0;
  // What was last put on her joints, what she was shown when the source last
  // changed, and how far the fade from that has got (0 to 1).
  private shown: { [name: string]: quat } = {};
  private shownHips: vec3 | null = null;
  private fadeFrom: { [name: string]: quat } = {};
  private fadeHipsFrom = vec3.zero();
  private fadeT = 1;
  // As an avatar: where her feet were when the pinch that moves her began,
  // and where it has asked them to go; the ring's pinch and her heading then.
  private moveFrom: vec3 | null = null;
  private moveTo: vec3 | null = null;
  private ringStart: vec3 | null = null;
  private ringHeading = 0;

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => {
      this.findJoints(this.rig);
      const missing = JOINTS.filter((n) => !this.joints[n]);
      if (missing.length) print("DancerController: joints not found: " + missing.join(", "));
      else {
        this.findStance();
        this.hipsRest = this.joints["Hips"].getLocalPosition();
      }
      this.findClips();
      this.floorY = this.camera.getTransform().getWorldPosition().y - this.floorBelowEyes;
      this.hit.onHoverEnter.add(() => {
        this.hovered = true;
        DressAudio.play("HemHover", 0.7);
      });
      this.hit.onHoverExit.add(() => (this.hovered = false));
      this.hit.onTriggerStart.add((e: InteractorEvent) => this.onPinch(e));
      this.hit.onTriggerUpdate.add((e: InteractorEvent) => this.onPull(e));
      this.hit.onTriggerEnd.add(() => this.onRelease());
      this.hit.onTriggerCanceled.add(() => this.onRelease());
      // A pull ends away from where it began, so the release usually
      // arrives as "outside".
      this.hit.onTriggerEndOutside.add(() => this.onRelease());
      this.resetButton.onTriggerEnd.add(() => this.sendBack());
      if (this.turnRing) {
        const ring = this.turnRing.getComponent(Interactable.getTypeName()) as Interactable;
        ring.onTriggerStart.add((e: InteractorEvent) => this.onRingStart(e));
        ring.onTriggerUpdate.add((e: InteractorEvent) => this.onRingTurn(e));
        ring.onTriggerEnd.add(() => (this.ringStart = null));
        ring.onTriggerCanceled.add(() => (this.ringStart = null));
        ring.onTriggerEndOutside.add(() => (this.ringStart = null));
        this.turnRing.enabled = false;
      }
      this.toPicture();
    });
    this.createEvent("LateUpdateEvent").bind(() => this.onUpdate(getDeltaTime()));
  }

  // For the tests and for other scripts.
  get currentState(): DancerState {
    return this.state;
  }
  get isDancing(): boolean {
    return this.state === "out" && this.danceWeight > 0.5;
  }
  get isWalking(): boolean {
    return this.state === "out" && (this.walkingNow || this.backingNow);
  }
  // A joint's angles as last posed, in degrees about x, y and z.
  jointAngles(name: string): [number, number, number] {
    return this.pose[name] || [0, 0, 0];
  }

  // Where a joint is in `body`'s own space, in which her feet are the
  // origin, she faces +z and is 100 tall whether she is a picture or out.
  bodyPoint(name: string): vec3 | null {
    const joint = this.joints[name];
    if (!joint) return null;
    return this.body.getTransform().getInvertedWorldTransform().multiplyPoint(joint.getWorldPosition());
  }

  // Out of the picture, if she is in it: she steps out as if pulled.
  comeOut() {
    if (this.state === "painted" || this.state === "leaning") this.stepOut();
  }

  private findJoints(o: SceneObject) {
    if (JOINTS.indexOf(o.name) >= 0) this.joints[o.name] = o.getTransform();
    for (let i = 0; i < o.getChildrenCount(); i++) this.findJoints(o.getChild(i));
  }

  // The AnimationPlayer in her model, and the named clips it really has.
  private findClips() {
    const find = (o: SceneObject): AnimationPlayer | null => {
      const p = o.getComponent("Component.AnimationPlayer") as AnimationPlayer;
      if (p) return p;
      for (let i = 0; i < o.getChildrenCount(); i++) {
        const hit = find(o.getChild(i));
        if (hit) return hit;
      }
      return null;
    };
    this.player = find(this.rig);
    if (this.player) this.player.stopAll();
    const has = (n: string) => this.player !== null && this.player.getClip(n) !== null;
    const named = (this.danceClips || []).concat(this.walkClip ? [this.walkClip] : []);
    const missing = named.filter((n) => !has(n));
    if (missing.length) print("DancerController: clips not found: " + missing.join(", "));
    this.danceClips = (this.danceClips || []).filter(has);
    if (this.walkClip && !has(this.walkClip)) this.walkClip = "";
  }

  // Her pose comes from this clip from now on ("" for the script's), faded
  // in from what she shows now.
  private useClip(name: string) {
    if (name === this.clipNow) return;
    this.startFade();
    if (this.clipNow && this.player) this.player.stopClip(this.clipNow);
    this.clipNow = name;
    if (!name || !this.player) return;
    const clip = this.player.getClip(name);
    clip.playbackMode = PlaybackMode.Single;
    clip.playbackSpeed = 1;
    this.player.playClipAt(name, 0);
  }

  private startFade() {
    for (const name of JOINTS) this.fadeFrom[name] = this.shown[name] || this.joints[name].getLocalRotation();
    this.fadeHipsFrom = this.shownHips || this.joints["Hips"].getLocalPosition();
    this.fadeT = 0;
  }

  // Generated figures stand in whatever A-pose the picture had: arms held
  // out, feet apart, more or less. This measures the model as it arrives
  // and works out the turn at each shoulder, elbow and hip that brings it to
  // one relaxed stand (arms 10° out, forearms 14°, legs 2°), so the poses
  // above mean the same on every figure. Call before anything is posed.
  private findStance() {
    const toModel = this.rig.getTransform().getInvertedWorldTransform();
    const at = (name: string) => toModel.multiplyPoint(this.joints[name].getWorldPosition());
    // How far the line from a to b leans out from straight down, in degrees
    // about z: positive towards +x.
    const lean = (a: vec3, b: vec3) => Math.atan2(b.x - a.x, a.y - b.y) / DEG;
    let lift = 0;
    for (const [side, s] of [["Left", 1], ["Right", -1]] as [string, number][]) {
      const shoulder = at(side + "Arm"), elbow = at(side + "ForeArm"), wrist = at(side + "Hand");
      const arm = 10 * s - lean(shoulder, elbow);
      this.stance[side + "Arm"] = [0, 0, arm];
      this.stance[side + "ForeArm"] = [0, 0, 14 * s - lean(elbow, wrist) - arm];
      this.stance[side + "Hand"] = [0, 0, -14 * s];
      const hip = at(side + "UpLeg"), ankle = at(side + "Foot");
      const leg = 2 * s - lean(hip, ankle);
      this.stance[side + "UpLeg"] = [0, 0, leg];
      // The foot turns back by as much, so its sole stays on the floor.
      this.stance[side + "Foot"] = [0, 0, -leg];
      const length = Math.hypot(ankle.x - hip.x, ankle.y - hip.y);
      lift = Math.max(lift, length * Math.cos(2 * DEG) - (hip.y - ankle.y));
    }
    this.stanceLift = lift;
  }

  private paintedScale(): number {
    return this.paintedAnchor.getTransform().getWorldScale().x;
  }
  private paintedHeading(): number {
    const f = this.paintedAnchor.getTransform().getWorldRotation().multiplyVec3(Z);
    return Math.atan2(f.x, f.z);
  }

  // Her feet, heading (0 faces +z), height as a world scale, and how flat she is.
  private place(pos: vec3, heading: number, scale: number, flat: number) {
    const t = this.figure.getTransform();
    t.setWorldPosition(pos);
    t.setWorldRotation(quat.angleAxis(heading, Y));
    t.setWorldScale(new vec3(scale, scale, scale));
    this.body.getTransform().setLocalScale(new vec3(1, 1, flat));
    this.heading = heading;
  }

  private toPicture() {
    this.state = "painted";
    this.stateT = 0;
    this.lean = 0;
    this.leanVel = 0;
    this.grabStart = null;
    this.walkWeight = 0;
    this.danceWeight = 0;
    this.walkingNow = false;
    this.backingNow = false;
    this.moveTo = null;
    this.place(this.paintedAnchor.getTransform().getWorldPosition(), this.paintedHeading(), this.paintedScale(), FLAT);
  }

  private sendBack() {
    if (this.state === "painted" || this.state === "returning") return;
    const t = this.figure.getTransform();
    this.from = { pos: t.getWorldPosition(), heading: this.heading, scale: t.getWorldScale().x };
    this.state = "returning";
    this.stateT = 0;
    this.walkingNow = false;
    this.backingNow = false;
    DressAudio.play("DressReturn");
  }

  private pinchPoint(e: InteractorEvent): vec3 {
    const i = e.interactor;
    return global.deviceInfoSystem.isEditor() ? i.planecastPoint : i.startPoint;
  }

  private onPinch(e: InteractorEvent) {
    if (this.state === "out") {
      if (this.avatar) {
        this.moveFrom = this.figure.getTransform().getWorldPosition();
        this.grabStart = this.pinchPoint(e);
        return;
      }
      this.wantsDance = !this.wantsDance;
      DressAudio.play(this.wantsDance ? "LabelFound" : "TurnSwish");
      return;
    }
    if (this.state !== "painted") return;
    this.state = "leaning";
    this.grabStart = this.pinchPoint(e);
    DressAudio.play("FabricPull");
  }

  private onPull(e: InteractorEvent) {
    if (!this.grabStart) return;
    const p = this.pinchPoint(e);
    if (!p) return;
    if (this.state === "out" && this.moveFrom) this.moveTo = this.moved(this.moveFrom, p.sub(this.grabStart));
    if (this.state !== "leaning") return;
    this.lean = Math.min(1, p.sub(this.grabStart).length / this.pullDistance);
    if (this.lean >= 1) this.stepOut();
  }

  private onRelease() {
    if (this.state === "leaning") this.state = "painted"; // sinks back in onUpdate
    this.grabStart = null;
    this.moveFrom = null;
  }

  // Where a pinch that moved by `drag` sends her feet from `from`: along
  // the floor as the hand goes sideways, and away as it goes up or out. A
  // hand held out moves her as far as it covers at her distance.
  private moved(from: vec3, drag: vec3): vec3 {
    const cam = this.camera.getTransform();
    const eye = cam.getWorldPosition();
    const right = new vec3(cam.right.x, 0, cam.right.z).normalize();
    const away = new vec3(cam.back.x, 0, cam.back.z).normalize();
    const gain = global.deviceInfoSystem.isEditor() ? 1 : Math.max(1, from.sub(eye).length / 45);
    const to = from.add(right.uniformScale(drag.dot(right) * gain)).add(away.uniformScale((drag.dot(away) + 2 * drag.y) * gain));
    // Never into the wearer.
    const gap = new vec3(to.x - eye.x, 0, to.z - eye.z);
    const near = gap.length < TOO_CLOSE ? eye.add(gap.normalize().uniformScale(TOO_CLOSE)) : to;
    return new vec3(near.x, this.floorY, near.z);
  }

  private onRingStart(e: InteractorEvent) {
    if (this.state !== "out") return;
    this.ringStart = this.pinchPoint(e);
    this.ringHeading = this.heading;
    DressAudio.play("TurnSwish");
  }

  // The ring's near edge goes the way the hand sweeps, and she turns with
  // it. The sweep is taken as the angle it subtends at the eye, carried out
  // to her, so a hand held out at arm's length turns her as much as the
  // editor's pointer at her feet.
  private onRingTurn(e: InteractorEvent) {
    if (this.state !== "out" || !this.ringStart) return;
    const p = this.pinchPoint(e);
    if (!p) return;
    const cam = this.camera.getTransform();
    const eye = cam.getWorldPosition();
    const feet = this.figure.getTransform().getWorldPosition();
    const sweep = (p.sub(this.ringStart).dot(cam.right) / Math.max(p.sub(eye).length, 10)) * feet.sub(eye).length;
    // Turning her by +a moves the near edge along (cos b, 0, -sin b), b
    // being the way from her to the wearer.
    const b = this.headingTo(feet, eye);
    const along = new vec3(Math.cos(b), 0, -Math.sin(b)).dot(cam.right) >= 0 ? 1 : -1;
    this.heading = this.ringHeading + (along * sweep) / RING_RADIUS;
  }

  private stepOut() {
    const t = this.figure.getTransform();
    this.from = { pos: t.getWorldPosition(), heading: this.heading, scale: t.getWorldScale().x };
    this.state = "stepping";
    this.stateT = 0;
    this.wantsDance = true;
    this.moveTo = null;
    DressAudio.play("TearFree");
  }

  // Where she lands: on the floor, in front of her frame.
  private landing(): vec3 {
    const a = this.paintedAnchor.getTransform();
    const out = a.getWorldRotation().multiplyVec3(Z);
    const p = a.getWorldPosition().add(out.uniformScale(75));
    return new vec3(p.x, this.floorY, p.z);
  }

  private headingTo(from: vec3, to: vec3): number {
    return Math.atan2(to.x - from.x, to.z - from.z);
  }

  private onUpdate(dt: number) {
    if (!this.joints["Hips"]) return;
    this.clock += dt;
    this.stateT += dt;
    const life = this.heightCm / 100;
    const cam = this.camera.getTransform().getWorldPosition();
    let lookAtWearer = 0;
    // A clip that has played to its end gives way to the next dance, or
    // starts again.
    if (this.clipNow && this.player && !this.player.getClipIsPlaying(this.clipNow)) {
      if (this.clipNow !== this.walkClip) this.danceIndex++;
      this.startFade();
      this.clipNow = "";
    }
    // The clip her pose should come from this frame, and how fast it plays.
    let want = "";
    let walkRate = 0;

    if (this.state === "painted" || this.state === "leaning") {
      // Let go early and she sinks back into the canvas on a spring.
      if (this.state === "painted" && (this.lean !== 0 || this.leanVel !== 0)) {
        this.leanVel += (-120 * this.lean - 16 * this.leanVel) * dt;
        this.lean = Math.max(0, this.lean + this.leanVel * dt);
        if (this.lean < 0.002 && Math.abs(this.leanVel) < 0.02) { this.lean = 0; this.leanVel = 0; }
      }
      const a = this.paintedAnchor.getTransform();
      const out = a.getWorldRotation().multiplyVec3(Z);
      const s = this.paintedScale();
      // Pulled, she comes 22 cm out of the canvas, half as thick as she
      // will be and an eighth larger: enough to see from across the room.
      this.place(a.getWorldPosition().add(out.uniformScale(22 * this.lean)), this.paintedHeading(), s * (1 + 0.12 * this.lean), FLAT + 0.45 * this.lean);
      lookAtWearer = this.hovered || this.state === "leaning" ? 1 : 0;
    } else if (this.state === "stepping") {
      const t = Math.min(1, this.stateT / STEP_OUT_SECONDS);
      const e = smooth(t);
      const to = this.landing();
      const pos = vec3.lerp(this.from.pos, to, e);
      // Out and over the frame's lower edge before she comes down.
      pos.y += 12 * Math.sin(Math.PI * e) * (1 - e);
      const flat = FLAT + 0.45 + (1 - FLAT - 0.45) * smooth(t / 0.4);
      this.place(pos, this.from.heading, this.from.scale + (life - this.from.scale) * e, Math.min(1, flat));
      this.walkWeight = Math.sin(Math.PI * t);
      this.walkPhase += dt * 7;
      lookAtWearer = 1;
      if (t >= 1) {
        this.state = "out";
        this.stateT = 0;
        this.walkWeight = 0;
        DressAudio.play("GarmentSettle");
        print("DancerController: she is out of the picture");
      }
    } else if (this.state === "out" && this.avatar) {
      // She stands to be dressed, gliding to wherever she is moved.
      const pos = this.figure.getTransform().getWorldPosition();
      const next = vec3.lerp(pos, this.moveTo || pos, 1 - Math.exp(-12 * dt));
      this.walkWeight = Math.max(0, this.walkWeight - dt / 0.3);
      this.danceWeight = Math.max(0, this.danceWeight - dt / 0.35);
      this.place(new vec3(next.x, this.floorY, next.z), this.heading, life, 1);
      lookAtWearer = 1;
    } else if (this.state === "out") {
      const t = this.figure.getTransform();
      const pos = t.getWorldPosition();
      const gap = new vec3(cam.x - pos.x, 0, cam.z - pos.z);
      const far = gap.length;
      // She sets off when the wearer is far and stops when she is near
      // again; and she steps back when the wearer walks into her.
      if (!this.walkingNow && far > this.followBeyond) this.walkingNow = true;
      if (this.walkingNow && far <= this.followTo) this.walkingNow = false;
      if (!this.backingNow && far < TOO_CLOSE) this.backingNow = true;
      if (this.backingNow && far >= ROOM_ENOUGH) this.backingNow = false;
      const moving = this.walkingNow || this.backingNow;
      const wanted = this.headingTo(pos, cam);
      const turn = clamp(turnTo(this.heading, wanted), -TURN_SPEED * dt, TURN_SPEED * dt);
      const heading = this.heading + turn;
      let next = pos;
      if (moving) {
        // She walks the way she faces, so a turn is a curve, not a slide;
        // backing off, she keeps facing the wearer.
        const speed = (this.backingNow ? -BACK_SPEED : WALK_SPEED) * (life / 1.65) * this.walkWeight;
        next = pos.add(new vec3(Math.sin(heading), 0, Math.cos(heading)).uniformScale(speed * dt));
        this.walkPhase += ((speed * dt) / (0.36 * this.heightCm)) * Math.PI;
      }
      this.walkWeight = clamp(this.walkWeight + (moving ? dt / 0.35 : -dt / 0.3), 0, 1);
      const dance = this.wantsDance && !moving && this.stateT > 0.6 ? 1 : 0;
      this.danceWeight = clamp(this.danceWeight + (dance ? dt / 0.6 : -dt / 0.35), 0, 1);
      if (this.walkingNow && this.walkClip) {
        want = this.walkClip;
        walkRate = (WALK_SPEED * (life / 1.65) * this.walkWeight) / (this.walkClipSpeed * this.heightCm);
      } else if (dance && this.danceClips.length) want = this.danceClips[this.danceIndex % this.danceClips.length];
      this.place(new vec3(next.x, this.floorY, next.z), heading, life, 1);
      lookAtWearer = 1 - this.walkWeight * (this.backingNow ? 0 : 1);
    } else {
      // Back to the frame, shrinking and flattening as she arrives.
      const t = Math.min(1, this.stateT / RETURN_SECONDS);
      const e = smooth(t);
      const a = this.paintedAnchor.getTransform();
      const pos = vec3.lerp(this.from.pos, a.getWorldPosition(), e);
      pos.y += 10 * Math.sin(Math.PI * e);
      const heading = this.from.heading + turnTo(this.from.heading, this.paintedHeading()) * e;
      this.place(pos, heading, this.from.scale + (this.paintedScale() - this.from.scale) * e, 1 - (1 - FLAT) * smooth((t - 0.5) / 0.5));
      this.walkWeight = Math.max(0, this.walkWeight - dt / 0.3);
      this.danceWeight = Math.max(0, this.danceWeight - dt / 0.3);
      if (t >= 1) this.toPicture();
    }
    this.useClip(want);
    if (this.turnRing) {
      const show = this.avatar && this.state === "out";
      if (this.turnRing.enabled !== show) this.turnRing.enabled = show;
      if (show) {
        const feet = this.figure.getTransform().getWorldPosition();
        const ring = this.turnRing.getTransform();
        ring.setWorldPosition(new vec3(feet.x, this.floorY + 0.5, feet.z));
        ring.setWorldRotation(quat.angleAxis(this.heading, Y));
      }
    }
    if (want && want === this.walkClip && this.player) this.player.getClip(want).playbackSpeed = walkRate;

    // The pose: standing, with walking and dancing mixed in by their weights.
    const [stand, walk, dance] = this.scratch;
    standing(this.clock, stand);
    walking(this.walkPhase, walk);
    const beat = (this.clock * this.danceBpm) / 60;
    dancing(beat, dance);
    const ww = this.walkWeight;
    const dw = this.danceWeight * (1 - ww);
    const sw = 1 - ww - dw;
    for (const name of JOINTS) {
      const a = stand[name], b = walk[name], c = dance[name], base = this.stance[name];
      const p = this.pose[name] || (this.pose[name] = [0, 0, 0]);
      for (let k = 0; k < 3; k++) p[k] = (base ? base[k] : 0) + (a ? a[k] : 0) * sw + (b ? b[k] : 0) * ww + (c ? c[k] : 0) * dw;
    }
    // Her head turns to the wearer, as far as a neck goes.
    if (lookAtWearer > 0) {
      const head = this.joints["Head"].getWorldPosition();
      const yaw = clamp(turnTo(this.heading, this.headingTo(head, cam)), -55 * DEG, 55 * DEG) / DEG;
      const flatDist = Math.max(1, Math.hypot(cam.x - head.x, cam.z - head.z));
      const pitch = clamp(-Math.atan2(cam.y - head.y, flatDist), -25 * DEG, 25 * DEG) / DEG;
      this.pose.Neck[1] += 0.4 * yaw * lookAtWearer;
      this.pose.Head[1] += 0.6 * yaw * lookAtWearer;
      this.pose.Head[0] += pitch * lookAtWearer;
    }
    // What she shows: the clip's pose, which the AnimationPlayer has just put
    // on her joints, or the script's; faded in from what she showed when the
    // source last changed.
    const fromClip = this.clipNow !== "";
    this.fadeT = Math.min(1, this.fadeT + dt / FADE_SECONDS);
    const k = smooth(this.fadeT);
    for (const name of JOINTS) {
      const joint = this.joints[name];
      const p = this.pose[name];
      // x first, then y, then z: the order rig_person.js was checked with.
      let q = fromClip ? joint.getLocalRotation() : quat.angleAxis(p[2] * DEG, Z).multiply(quat.angleAxis(p[1] * DEG, Y)).multiply(quat.angleAxis(p[0] * DEG, X));
      if (k < 1) q = quat.slerp(this.fadeFrom[name], q, k);
      joint.setLocalRotation(q);
      this.shown[name] = q;
    }
    const hips = this.joints["Hips"];
    let at: vec3;
    if (fromClip) at = hips.getLocalPosition();
    else {
      // Bent knees shorten her legs: lower her by what the straighter leg
      // lost, so that foot stays on the floor, and let each walking step rise
      // and fall. Dancing, her weight moves over the foot she sways to.
      const bend = Math.min(this.pose.LeftLeg[0], this.pose.RightLeg[0]) * 0.5 * DEG;
      const lift = this.stanceLift - 0.47 * (1 - Math.cos(bend)) - 0.012 * ww * Math.abs(Math.sin(this.walkPhase));
      const rest = this.hipsRest || (this.hipsRest = hips.getLocalPosition());
      const swayX = 0.035 * dw * Math.sin(Math.PI * beat * 0.5);
      at = new vec3(rest.x + swayX, rest.y + lift, rest.z);
    }
    if (k < 1) at = vec3.lerp(this.fadeHipsFrom, at, k);
    hips.setLocalPosition(at);
    this.shownHips = at;
  }

  // Where the hips joint sits in the model, before any pose moves it.
  private hipsRest: vec3 | null = null;
}

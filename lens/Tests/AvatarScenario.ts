// The person in the picture as the avatar: a dress's label puts the dress
// on her and she steps out wearing it, a pinch-drag moves her, the ring at
// her feet turns her, and the palm view saves the outfit to her closet,
// takes it off and puts it back on from the closet.
// Guards what fails quietly: an outfit that never appears or doesn't
// follow her, a ring that moves her instead of turning her, and a closet
// that doesn't keep what was saved.
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { LeafHandInteractor } from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { sleep } from "Leaf.lspkg/Utils/common/Utils";
import { DancerController } from "../Scripts/DancerController";
import { PalmView } from "../Scripts/PalmView";
import { Wardrobe } from "../Scripts/Wardrobe";
import { control, object, openLabelOf, until, words } from "./DressLeaf";

const Z = new vec3(0, 0, 1);

@component
export class AvatarScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500);
    const hand = LeafHandInteractor.get("right");
    const bo = object("Exhibit_dancer").getComponent(DancerController.getTypeName()) as DancerController;
    const wardrobe = object("Wardrobe").getComponent(Wardrobe.getTypeName()) as Wardrobe;
    const palm = object("PalmPanel").getComponent(PalmView.getTypeName()) as PalmView;
    const figure = object("Figure_dancer").getTransform();
    const camera = object("Camera Object").getTransform();
    // The closet outlives the Lens: empty what an earlier run saved.
    for (const o of wardrobe.saved.slice()) wardrobe.forget(o.id);
    expect(bo.currentState).toBe("painted");

    // The dress's label offers her; she comes out wearing it, and the dress
    // itself goes back into its picture.
    await openLabelOf("sofia");
    expect(object("LabelWear").enabled).toBe(true);
    await hand.trigger(control("LabelWear"));
    await until(() => bo.currentState === "out", 6, "her to step out of the picture");
    expect(wardrobe.wearing ? wardrobe.wearing.id : "").toBe("sofia");
    await until(() => !object("GrabVolume_sofia").enabled, 3, "the dress to go back into its picture");
    await sleep(800);
    expect(bo.isDancing).toBe(false);

    // A pinch-drag moves her across the floor, and the outfit goes along.
    const right = new vec3(camera.right.x, 0, camera.right.z).normalize();
    const before = figure.getWorldPosition();
    await hand.drag(control("FigureHit_dancer"), right.uniformScale(40), 900);
    await sleep(800);
    const moved = figure.getWorldPosition().sub(before);
    expect(Math.hypot(moved.x, moved.z) > 25).toBe(true);
    const outfit = object("Outfit").getTransform().getWorldPosition();
    const feet = figure.getWorldPosition();
    expect(Math.hypot(outfit.x - feet.x, outfit.z - feet.z) < 10).toBe(true);

    // The ring at her feet turns her where she stands.
    const heading = () => {
      const f = figure.getWorldRotation().multiplyVec3(Z);
      return Math.atan2(f.x, f.z);
    };
    const h0 = heading();
    const at = figure.getWorldPosition();
    await hand.drag(control("TurnRing_dancer"), right.uniformScale(30), 900);
    await sleep(400);
    const turned = Math.abs(Math.atan2(Math.sin(heading() - h0), Math.cos(heading() - h0)));
    expect(turned > 0.5).toBe(true);
    expect(figure.getWorldPosition().sub(at).length < 2).toBe(true);

    // The palm view: her side saves the outfit to the closet, then takes it
    // off; the closet side puts it back on.
    const left = LeafHandInteractor.get("left");
    await left.hand.makeGesture("palm");
    await left.hand.setScreenPosition(new vec2(0.35, 0.65), 45);
    await until(() => palm.isOpen, 3, "the palm view to open");
    await hand.trigger(control("PalmSlot0"));
    await until(() => wardrobe.isSaved("sofia"), 2, "the outfit to be saved");
    expect(words("PalmHeading").indexOf("CLOSET") >= 0).toBe(true);
    await hand.trigger(control("TabBo"));
    await sleep(300);
    await hand.trigger(control("PalmSlot1"));
    await until(() => wardrobe.wearing === null, 2, "the outfit to come off");
    await hand.trigger(control("TabCloset"));
    await sleep(300);
    await hand.trigger(control("PalmSlot0"));
    await until(() => wardrobe.wearing !== null && wardrobe.wearing.id === "sofia", 2, "the saved outfit to go back on");
    // The palm hand pinching doesn't press its own panel: her side's "Take
    // it off" is up. Turning the hand over closes the view.
    await hand.trigger(control("TabBo"));
    await sleep(300);
    await left.hand.makeGesture("pinch");
    await sleep(600);
    expect(wardrobe.wearing !== null && wardrobe.wearing.id === "sofia").toBe(true);
    await left.hand.makeGesture("backhand");
    await until(() => !palm.isOpen, 3, "the palm view to close");
    await left.hand.hide();

    // The nameplate sends her back into her picture, still dressed.
    await hand.trigger(control("PlaqueReset_dancer"));
    await until(() => bo.currentState === "painted", 4, "her to go back into her picture");
    expect(wardrobe.wearing !== null).toBe(true);
    for (const o of wardrobe.saved.slice()) wardrobe.forget(o.id);
  }
}

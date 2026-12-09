// A thing in a painting: pull the house off its canvas and it comes to
// stand in front of you at its real size, its label open; sweep it round,
// choose the size, confirm, and send it back with the nameplate.
// Guards that the house leaves its picture whole (not flat, not painted
// size) and that its label sells the catalog's thing, with no try-on.
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { LeafHandInteractor } from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { sleep } from "Leaf.lspkg/Utils/common/Utils";
import { PaintingObject } from "../Scripts/PaintingObject";
import { control, object, until, words } from "./DressLeaf";

@component
export class HouseScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500);
    const hand = LeafHandInteractor.get("right");
    const exhibit = object("Exhibit_house");
    const house = exhibit.getComponent(PaintingObject.getTypeName()) as PaintingObject;
    const item = object("Figure_house").getTransform();
    const body = object("FigureBody_house").getTransform();
    const camera = object("Camera Object").getTransform();

    // In its picture it is flat and painted large.
    expect(house.currentState).toBe("painted");
    expect(body.getLocalScale().z < 0.1).toBe(true);
    expect(item.getWorldScale().y > 40).toBe(true);

    // The pull is across the picture and down, like a dress's hem.
    const pull = exhibit.getTransform().right.uniformScale(22).add(new vec3(0, -34, 0));
    try {
      await hand.drag(control("FigureHit_house"), pull, 900);
    } catch (e) {
      print(`HouseScenario: the house left the hand mid-drag (${e})`);
    }
    await until(() => house.currentState === "out", 5, "the house to come out of its picture");

    // How far off the middle of the view the house stands, in degrees.
    const offMiddle = () => {
      const to = item.getWorldPosition().sub(camera.getWorldPosition());
      const look = camera.back; // the camera looks down its local -Z
      return (Math.acos(Math.min(1, new vec3(to.x, 0, to.z).normalize().dot(new vec3(look.x, 0, look.z).normalize()))) * 180) / Math.PI;
    };

    // Out: whole, its real 17 cm, within arm's reach, on its stand, in the
    // middle of the view.
    expect(body.getLocalScale().z).toBe(1);
    expect(Math.abs(item.getWorldScale().y - house.heightCm) < 0.01).toBe(true);
    expect(item.getWorldPosition().sub(camera.getWorldPosition()).length < 90).toBe(true);
    expect(object("Stand_house").enabled).toBe(true);
    expect(offMiddle() < 5).toBe(true);

    // Its label opens by itself: the catalog's house, nothing to try on.
    // The house steps aside, clear of it.
    await until(() => object("LabelFrame").enabled && words("LabelHeading") === "Choose a size", 6, "the house's label");
    expect(words("LabelName").includes("BEL 05")).toBe(true);
    expect(object("LabelTryOn").enabled).toBe(false);
    expect(object("LabelWear").enabled).toBe(false);
    await until(() => offMiddle() > 12, 3, "the house to stand clear of its label");

    // A sideways sweep turns it.
    const facing = () => item.getWorldRotation().multiplyVec3(new vec3(0, 0, 1));
    const before = facing();
    await hand.drag(control("FigureHit_house"), camera.right.uniformScale(12), 700);
    await sleep(300);
    expect(facing().dot(before) < 0.9).toBe(true);

    // Size, total, confirm. "17 cm" is a long label, so it is on a wide chip.
    await hand.trigger(control("WideSize0"));
    await until(() => words("LabelHeading").indexOf("Your order") === 0, 12, "the shop's total");
    expect(words("LabelBody").includes("BEL 05")).toBe(true);
    // The shop prices shipping at its checkout: the total doesn't hold it.
    expect(words("LabelBody").includes("not included")).toBe(true);
    await hand.trigger(control("LabelPrimary"));
    await until(() => words("LabelHeading").indexOf("Ordered") === 0, 15, "the order to be confirmed");
    await hand.trigger(control("LabelPrimary"));
    await until(() => !object("LabelFrame").enabled, 4, "the label to close");
    await until(() => offMiddle() < 5, 3, "the house to come back in front of you");

    // The nameplate puts it back in its picture.
    await hand.trigger(control("PlaqueReset_house"));
    await until(() => house.currentState === "painted", 4, "the house to go back into its picture");
    expect(body.getLocalScale().z < 0.1).toBe(true);
    expect(object("Stand_house").enabled).toBe(false);
  }
}

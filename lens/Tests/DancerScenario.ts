// The person in the picture: pull her out, and she stands on the floor at
// her real height, dances, stops and starts when pinched, walks after a
// wearer who is too far away, and goes back into her picture.
// Guards the things that go wrong silently with a generated, auto-rigged
// figure: joints that weren't found (she would never move), and a figure
// left flat, floating or the wrong size once she is out.
// She is tested as the dancer, not the avatar (AvatarScenario does that).
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { LeafHandInteractor } from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { sleep } from "Leaf.lspkg/Utils/common/Utils";
import { DancerController } from "../Scripts/DancerController";
import { control, object, until } from "./DressLeaf";

@component
export class DancerScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500);
    const hand = LeafHandInteractor.get("right");
    const exhibit = object("Exhibit_dancer");
    const dancer = exhibit.getComponent(DancerController.getTypeName()) as DancerController;
    const figure = object("Figure_dancer").getTransform();
    const body = object("FigureBody_dancer").getTransform();
    const camera = object("Camera Object").getTransform();
    const far = () => {
      const d = camera.getWorldPosition().sub(figure.getWorldPosition());
      return Math.hypot(d.x, d.z);
    };

    dancer.avatar = false;
    // In her picture she is flat and a little under a metre tall.
    expect(dancer.currentState).toBe("painted");
    expect(body.getLocalScale().z < 0.1).toBe(true);
    expect(figure.getWorldScale().y < 1).toBe(true);

    // The pull is across the picture and down, in the plane the pointer
    // moves in, like a dress's hem. She stops being a picture partway
    // through it, so the drag may end without its last update.
    const pull = exhibit.getTransform().right.uniformScale(22).add(new vec3(0, -34, 0));
    try {
      await hand.drag(control("FigureHit_dancer"), pull, 900);
    } catch (e) {
      print(`DancerScenario: she left the hand mid-drag (${e})`);
    }
    await until(() => dancer.currentState === "out", 6, "her to step out of the picture");

    // Out: whole, her real height, feet on the floor.
    expect(body.getLocalScale().z).toBe(1);
    expect(Math.abs(figure.getWorldScale().y - dancer.heightCm / 100) < 0.01).toBe(true);
    const floor = camera.getWorldPosition().y - dancer.floorBelowEyes;
    expect(Math.abs(figure.getWorldPosition().y - floor) < 1).toBe(true);

    // She dances: her arm is somewhere else a moment later.
    await until(() => dancer.isDancing, 4, "her to start dancing");
    const armBefore = dancer.jointAngles("LeftArm")[2];
    await sleep(700);
    expect(Math.abs(dancer.jointAngles("LeftArm")[2] - armBefore) > 3).toBe(true);

    // A pinch stops her, and another starts her again.
    await hand.trigger(control("FigureHit_dancer"));
    await until(() => !dancer.isDancing, 3, "her to stop dancing");
    await hand.trigger(control("FigureHit_dancer"));
    await until(() => dancer.isDancing, 3, "her to dance again");

    // She walks after a wearer who is too far away. LEAF's wearer doesn't
    // walk, so "too far" is brought to where the wearer already is.
    const start = far();
    dancer.followTo = start - 45;
    dancer.followBeyond = start - 20;
    await until(() => dancer.isWalking, 2, "her to set off");
    await until(() => !dancer.isWalking, 6, "her to arrive");
    expect(far() <= dancer.followTo + 1).toBe(true);
    expect(start - far() > 30).toBe(true);
    expect(Math.abs(figure.getWorldPosition().y - floor) < 1).toBe(true);

    // The nameplate sends her back into the picture.
    await hand.trigger(control("PlaqueReset_dancer"));
    await until(() => dancer.currentState === "painted", 4, "her to go back into her picture");
    expect(body.getLocalScale().z < 0.1).toBe(true);
  }
}

// Can a wearer actually operate Look's panel? This scenario uses LEAF's
// inverse-kinematics body: an avatar that turns its head and reaches with a
// real arm. The panel sits a metre away, beyond arm's length, so the reach
// is expected to go by the far-field ray; what must hold is that the pinch
// lands on "Find it" and the look-up starts.
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { createIKInteractor } from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { sleep } from "Leaf.lspkg/Utils/common/Utils";
import { control, until, words } from "./DressLeaf";

@component
export class LookReachScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500);
    // Made here, not in a field: the avatar's hands load asynchronously and
    // only run() lets LEAF wait for them.
    const body = createIKInteractor();
    expect(words("LookHeading")).toBe("Seen something to wear?");
    await body.trigger(control("LookFind"));
    await until(() => words("LookHeading") !== "Seen something to wear?", 5, "Look to react to the pinch");
  }
}

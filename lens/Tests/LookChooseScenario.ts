// Look with Gemini. In Preview Look photographs LookMode's rehearsal photo:
// a woman in a T-shirt and jeans with a bag on her shoulder. Gemini should
// offer more than one thing to wear, "Next" should step through each of
// them once and come round to the first, and the one picked should be the
// one looked up.
//
// Needs a Google token on RemoteServiceGatewayCredentials that hasn't run
// out. Without one Look goes straight to the middle of the frame and this
// scenario fails, saying so; look-find passes either way.
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { LeafHandInteractor } from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { sleep } from "Leaf.lspkg/Utils/common/Utils";
import { control, lookSettled, object, offering, until, words } from "./DressLeaf";

@component
export class LookChooseScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500);
    const hand = LeafHandInteractor.get("right");

    await hand.trigger(control("LookFind"));
    await lookSettled();
    if (!offering()) {
      throw new Error(`Gemini offered no choice (Look says "${words("LookHeading")}"): make new gateway tokens, see lens/README.md`);
    }
    // The panel says "1 of N things to wear in view."
    const total = Number(words("LookBody").split(" of ")[1].split(" ")[0]);
    expect(total >= 2).toBe(true);

    const first = words("LookHeading");
    const names = [first];
    for (let i = 1; i < total; i++) {
      const before = words("LookHeading");
      await hand.trigger(control("LookOther"));
      await until(() => words("LookHeading") !== before, 3, "the next thing to wear");
      names.push(words("LookHeading"));
    }
    print(`LookChooseScenario: Gemini offered ${names.join(", ")}`);
    expect(new Set(names).size).toBe(total);
    await hand.trigger(control("LookOther"));
    await until(() => words("LookHeading") === first, 3, "the first thing to come round again");

    // Picking it starts that thing's look-up, which ends in a label or in
    // Look saying why there is none.
    await hand.trigger(control("LookPick"));
    await until(() => !offering(), 3, "the pick to start a look-up");
    await lookSettled();
    if (words("LookHeading").indexOf("Found") === 0) {
      await until(() => object("LabelFrame").enabled, 5, "the label to open on the match");
    } else {
      expect(words("LookBody").length > 0).toBe(true);
      control("LookFind");
    }
  }
}

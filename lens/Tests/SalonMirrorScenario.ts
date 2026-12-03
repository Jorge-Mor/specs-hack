// The mirror: from a dress's label, "Try it on" swaps the label for the
// mirror, the photo button asks the backend for a fitting, and the result
// (or a clear reason there isn't one) comes back. Closing the mirror leaves
// neither panel in view.
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { LeafHandInteractor } from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { sleep } from "Leaf.lspkg/Utils/common/Utils";
import { control, object, openLabelOf, until, words } from "./DressLeaf";

@component
export class SalonMirrorScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500);
    const hand = LeafHandInteractor.get("right");

    await openLabelOf("sasha");
    await hand.trigger(control("LabelTryOn"));
    await until(() => object("MirrorFrame").enabled && !object("LabelFrame").enabled, 5, "the mirror to take the label's place");
    expect(words("MirrorTitle").includes("Sasha")).toBe(true);

    await hand.trigger(control("MirrorAction"));
    // Fitting hides the button; it comes back with the photo or with why not.
    await until(() => object("MirrorAction").enabled && words("MirrorBody").indexOf("Fitting") !== 0, 70, "the fitting to answer");
    const body = words("MirrorBody");
    expect(body.length > 0).toBe(true);
    print(`SalonMirrorScenario: the mirror answered "${words("MirrorTitle")}" / "${body}"`);
  }
}

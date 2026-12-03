// The salon, end to end: pull the Sofia dress out of its photograph, find
// the label on its back, choose a size, review the total, confirm, and
// hang the dress back by its hanger.
// Guards the promise that only Confirm orders: opening the label and
// choosing a size must stop at the review.
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils";
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { LeafHandInteractor } from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { sleep } from "Leaf.lspkg/Utils/common/Utils";
import { control, object, openLabelOf, until, words } from "./DressLeaf";

@component
export class SalonCheckoutScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500);
    const hand = LeafHandInteractor.get("right");

    expect(object("GrabVolume_sofia").enabled).toBe(false);
    expect(object("Hanger_sofia").enabled).toBe(false);
    await openLabelOf("sofia");
    // Out of its picture the dress hangs from its hanger.
    expect(object("Hanger_sofia").enabled).toBe(true);
    expect(words("LabelHeading")).toBe("Choose a size");
    expect(words("LabelName").includes("Sofia")).toBe(true);
    expect(object("LabelPrimary").enabled).toBe(false);

    // The first size in stock: a sold-out chip can't be pinched at all.
    for (let i = 0; i < 5 && words("LabelHeading") === "Choose a size"; i++) {
      const chip = findInteractableByName(`Size${i}`, undefined, true);
      if (!chip) continue;
      await hand.trigger(chip);
      await sleep(600);
    }
    await until(() => words("LabelHeading").indexOf("Your order") === 0, 12, "the shop's total");
    expect(words("LabelBody").includes("Sofia")).toBe(true);
    expect(object("LabelPrimary").enabled).toBe(true);
    // Nothing is bought yet, so there is no bag yet.
    expect(object("OrderBag").enabled).toBe(false);

    await hand.trigger(control("LabelPrimary"));
    await until(() => words("LabelHeading").indexOf("Ordered") === 0, 15, "the order to be confirmed");
    expect(words("LabelBody").includes("Order") || words("LabelBody").includes("order")).toBe(true);
    await until(() => object("OrderBag").enabled, 2, "the shopping bag to appear");

    // "Done" closes the label, and the bag goes with it.
    await hand.trigger(control("LabelPrimary"));
    await until(() => !object("LabelFrame").enabled, 4, "the label to close");
    await until(() => !object("OrderBag").enabled, 2, "the shopping bag to go");

    // A pinch on the hanger hangs the dress back in its picture, ready for
    // the next wearer.
    await hand.trigger(control("HangerHit_sofia"));
    await until(() => !object("GrabVolume_sofia").enabled, 4, "the dress to go back into its picture");
    expect(object("Hanger_sofia").enabled).toBe(false);
    expect(object("HemHit_sofia").enabled).toBe(true);
  }
}

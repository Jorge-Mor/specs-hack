// Look: "Find it" sends what the camera sees to the backend and the label
// opens on the best match, with the rest one "Next match" away. Look's own
// panel steps aside while the label is open and returns when it closes.
//
// Passes with or without Gemini: offered a choice of things to wear, it
// takes the first; otherwise Look has gone straight to the middle of the
// frame. look-choose is the scenario that insists on Gemini.
//
// Needs recognition on at the backend. With it off, or nothing found, the
// scenario checks that Look says so and offers another try.
import { Scenario } from "Leaf.lspkg/Scenarios/scenario/Scenario";
import { LeafHandInteractor } from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor";
import { expect } from "Leaf.lspkg/Utils/common/Expect";
import { sleep } from "Leaf.lspkg/Utils/common/Utils";
import { control, lookSettled, object, offering, until, words } from "./DressLeaf";

@component
export class LookScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500);
    const hand = LeafHandInteractor.get("right");

    expect(object("LookFrame").enabled).toBe(true);
    await hand.trigger(control("LookFind"));
    await lookSettled();
    if (offering()) {
      print(`LookScenario: Gemini offered "${words("LookHeading")}" (${words("LookBody")})`);
      await hand.trigger(control("LookPick"));
      await until(() => !offering(), 3, "the pick to start a look-up");
      await lookSettled();
    }

    const heading = words("LookHeading");
    if (heading.indexOf("Found") !== 0) {
      // Nothing to open a label on: Look must say why and offer another go.
      print(`LookScenario: no match ("${heading}" / "${words("LookBody")}")`);
      expect(words("LookBody").length > 0).toBe(true);
      control("LookFind");
      return;
    }

    await until(() => object("LabelFrame").enabled, 5, "the label to open on the match");
    expect(words("LabelMaker").includes("MATCH")).toBe(true);
    expect(words("LabelHeading")).toBe("Choose a size");
    await until(() => !object("LookFrame").enabled, 4, "Look's panel to step aside");

    // Stepping to the next match changes the product on the label.
    if (object("LabelSecondary").enabled) {
      const first = words("LabelName");
      await hand.trigger(control("LabelSecondary"));
      await until(() => words("LabelName") !== first, 4, "the next match");
    }
  }
}

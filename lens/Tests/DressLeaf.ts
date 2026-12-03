// Shared steps for the Lens's LEAF scenarios. LEAF (Lens Evaluation &
// Automation Framework) runs a scenario inside the live Lens with a
// simulated hand; run them from Lens Studio's LEAF panel.
//
// The scenarios talk to the demo backend through CheckoutClient.baseUrl, as
// the Lens does. They pass against the offline fixture checkout and, for
// Look, a server with recognition on (a stand-in for Google Vision does).
// Look photographs LookMode's rehearsal photo in Preview and shows it to
// Gemini for real when the gateway's Google token is still good.
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { findInteractableByName } from "Leaf.lspkg/Interactors/InteractableUtils";
import { LeafHandInteractor } from "Leaf.lspkg/Interactors/interactor/LeafTwoHandInteractor";
import { findSceneObjectByName, sleep } from "Leaf.lspkg/Utils/common/Utils";

export function object(name: string): SceneObject {
  const found = findSceneObjectByName(name);
  if (!found) throw new Error(`no scene object named "${name}"`);
  return found;
}

export function control(name: string): Interactable {
  const found = findInteractableByName(name, undefined, true);
  if (!found) throw new Error(`"${name}" is not there to pinch (missing or hidden)`);
  return found;
}

// The words a panel is showing in the Text named `name`.
export function words(name: string): string {
  return (object(name).getComponent("Component.Text") as Text).text;
}

// Waits until `done` holds, checking ten times a second; throws with `what`
// after `seconds`.
export async function until(done: () => boolean, seconds: number, what: string): Promise<void> {
  for (let waited = 0; waited < seconds * 1000; waited += 100) {
    if (done()) return;
    await sleep(100);
  }
  if (!done()) throw new Error(`timed out after ${seconds} s waiting for ${what}`);
}

// What Look's panel says while it hasn't been asked or is still working.
const LOOK_BUSY = ["Seen something to wear?", "Looking", "Looking it up"];

// Waits for Look to stop working: it then offers a choice, shows a match
// or says why there is none. Gemini gets 10 s and the shop look-up 15.
export async function lookSettled(): Promise<void> {
  await until(() => LOOK_BUSY.indexOf(words("LookHeading")) < 0, 30, "Look to answer");
}

// Look's panel is offering one of several things Gemini saw.
export function offering(): boolean {
  return !!findInteractableByName("LookPick", undefined, true);
}

// Pulls dress `id` out of its photograph, turns it until its label shows and
// opens the label. The salon's exhibits face the wearer, so the pull is
// across their own right and down, in the plane the pointer moves in.
export async function openLabelOf(id: string): Promise<void> {
  const hand = LeafHandInteractor.get("right");
  const exhibit = object(`Exhibit_${id}`).getTransform();
  const pull = exhibit.right.uniformScale(22).add(new vec3(0, -34, 0));
  // The hem stops being something to pinch the moment the dress tears free,
  // which is partway through this drag, so LEAF's drag ends without the
  // update it was waiting for. Whether the pull worked is judged by the
  // dress coming out, not by the drag finishing cleanly.
  try {
    await hand.drag(control(`HemHit_${id}`), pull, 900);
  } catch (e) {
    print(`DressLeaf: the hem left the hand mid-drag (${e})`);
  }
  await until(() => object(`GrabVolume_${id}`).enabled, 4, `the ${id} dress to come out of its photograph`);

  const tag = object(`TagHit_${id}`);
  for (let sweep = 0; sweep < 4 && !tag.enabled; sweep++) {
    await hand.drag(control(`GrabVolume_${id}`), exhibit.right.uniformScale(62), 1100);
    await sleep(400);
  }
  if (!tag.enabled) throw new Error(`turning the ${id} dress never showed its label`);

  await hand.trigger(control(`TagHit_${id}`));
  await until(() => object("LabelFrame").enabled && words("LabelHeading") !== "" && words("LabelHeading") !== "Loading…", 6, "the label to open");
  if (words("LabelHeading") === "The shop isn't reachable") {
    throw new Error("the backend isn't reachable: set CheckoutClient.baseUrl on DressExperience");
  }
}

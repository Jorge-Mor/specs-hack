// The Lens's LEAF scenarios. Lens Studio's LEAF panel lists and runs them;
// each one resets the Lens first.
import { scenariosIndex } from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator";
import { ScenarioMetadata } from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata";
import { AvatarScenario } from "./AvatarScenario";
import { DancerScenario } from "./DancerScenario";
import { HouseScenario } from "./HouseScenario";
import { LookChooseScenario } from "./LookChooseScenario";
import { LookReachScenario } from "./LookReachScenario";
import { LookScenario } from "./LookScenario";
import { SalonCheckoutScenario } from "./SalonCheckoutScenario";
import { SalonMirrorScenario } from "./SalonMirrorScenario";

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    { id: "salon-checkout", typename: SalonCheckoutScenario.getTypeName() },
    { id: "salon-mirror", typename: SalonMirrorScenario.getTypeName() },
    { id: "look-find", typename: LookScenario.getTypeName() },
    { id: "look-choose", typename: LookChooseScenario.getTypeName() },
    { id: "look-reach", typename: LookReachScenario.getTypeName() },
    { id: "dancer-out", typename: DancerScenario.getTypeName() },
    { id: "bo-avatar", typename: AvatarScenario.getTypeName() },
    { id: "house-buy", typename: HouseScenario.getTypeName() },
  ];
}

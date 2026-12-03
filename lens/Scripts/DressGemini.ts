// Gemini on the glasses, through Snap's Remote Service Gateway. Given a
// camera frame it names the things to wear in it and says where each one
// is. Look uses that to ask the wearer which thing they mean, and to send
// the backend that thing's own box instead of the middle of the frame.
//
// Follows CLAD's /specs-ai-remote-service and the gateway package's
// ExampleGeminiCalls.ts: Gemini.models() with gemini-2.5-flash. The token
// sits on the RemoteServiceGatewayCredentials component in the scene and
// runs out (CLAD says after about an hour), so Gemini is an extra and never
// a dependency: with no token, an expired one, no connection or an answer
// that makes no sense, garmentsIn() answers null and Look carries on with
// the middle of the frame.
//
// The frame leaves the glasses for Google by way of Snap. Look's panel says
// so, and nothing is sent until "Find it" is pinched.
// Runs in SPECS 27 Preview (Lens Studio 5.25.0, Remote Service Gateway 4.0.0).
import { Gemini } from "RemoteServiceGateway.lspkg/HostedExternal/Gemini";
import { GeminiTypes } from "RemoteServiceGateway.lspkg/HostedExternal/GeminiTypes";
import { AvaliableApiTypes, RemoteServiceGatewayCredentials } from "RemoteServiceGateway.lspkg/RemoteServiceGatewayCredentials";
import { Focus } from "./CheckoutClient";

export interface SeenGarment {
  // Plain words for it, as Gemini gave them: "white cotton T-shirt".
  name: string;
  // Where it is in the frame.
  focus: Focus;
}

const MODEL = "gemini-2.5-flash";
// As many as the wearer will step through on a small panel.
const MOST = 3;
// Long enough for a slow answer, short enough that falling back to the
// middle of the frame still feels like one look-up.
const TIMEOUT_S = 10;
// Gemini's boxes hug the thing; a shop's photo shows a little around it.
const MARGIN = 0.06;

const PROMPT =
  "This is what someone wearing smart glasses is looking at. " +
  `List up to ${MOST} things to wear or carry in it that a person could buy: clothes, shoes, bags, hats, jewellery. ` +
  "Put the one nearest the middle of the picture first. " +
  'For each give "name": a few plain words such as "white cotton T-shirt", with no brand unless its logo can be read; ' +
  'and "box_2d": its bounding box as [ymin, xmin, ymax, xmax] in thousandths of the picture. ' +
  "If there is nothing to wear or carry, return an empty list.";

const SCHEMA = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      name: { type: "STRING" },
      box_2d: { type: "ARRAY", items: { type: "INTEGER" } },
    },
    required: ["name", "box_2d"],
  },
};

// True once the scene's credentials hold a Google token. A new credentials
// component holds "[INSERT GOOGLE TOKEN HERE]".
function hasToken(): boolean {
  const token = RemoteServiceGatewayCredentials.getApiToken(AvaliableApiTypes.Google);
  return !!token && token.indexOf("INSERT") < 0;
}

// The answer to `work`, or null if it fails or takes longer than `seconds`.
function within<T>(script: BaseScriptComponent, seconds: number, work: Promise<T>): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = script.createEvent("DelayedCallbackEvent");
    timer.bind(() => {
      print(`DressGemini: no answer in ${seconds} s`);
      resolve(null);
    });
    timer.reset(seconds);
    work.then(
      (value) => {
        script.removeEvent(timer);
        resolve(value);
      },
      (error) => {
        script.removeEvent(timer);
        print(`DressGemini: ${error}`);
        resolve(null);
      },
    );
  });
}

// Gemini's [ymin, xmin, ymax, xmax] in thousandths, as a Focus with a
// margin. Null for a box that isn't one.
function focusOf(box: unknown): Focus | null {
  if (!Array.isArray(box) || box.length !== 4 || box.some((v) => typeof v !== "number")) return null;
  const [y0, x0, y1, x1] = (box as number[]).map((v) => Math.min(Math.max(v / 1000, 0), 1));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 0.03 || h < 0.03) return null;
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.min(w * (1 + 2 * MARGIN), 1), h: Math.min(h * (1 + 2 * MARGIN), 1) };
}

// The things to wear in `photo` (a JPEG data URI), the most central first:
// an empty list when Gemini sees none, null when Gemini couldn't be asked.
export async function garmentsIn(script: BaseScriptComponent, photo: string): Promise<SeenGarment[] | null> {
  if (!hasToken()) {
    print("DressGemini: no Google token in RemoteServiceGatewayCredentials");
    return null;
  }
  const request: GeminiTypes.Models.GenerateContentRequest = {
    model: MODEL,
    type: "generateContent",
    body: {
      contents: [{ role: "user", parts: [{ inlineData: { mimeType: "image/jpeg", data: photo.substring(photo.indexOf(",") + 1) } }, { text: PROMPT }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: "application/json",
        responseSchema: SCHEMA,
        // Finding boxes needs no deliberation, and thinking adds seconds.
        thinkingConfig: { thinkingBudget: 0 },
      },
    },
  };
  const response = await within(script, TIMEOUT_S, Gemini.models(request));
  if (!response) return null;
  const parts = (response.candidates && response.candidates[0] && response.candidates[0].content && response.candidates[0].content.parts) || [];
  const text = parts.map((p) => p.text || "").join("");
  let listed: unknown;
  try {
    listed = JSON.parse(text);
  } catch (e) {
    print(`DressGemini: unreadable answer (${text.length} characters)`);
    return null;
  }
  if (!Array.isArray(listed)) return null;
  const seen: SeenGarment[] = [];
  for (const entry of listed as { name?: unknown; box_2d?: unknown }[]) {
    const focus = entry ? focusOf(entry.box_2d) : null;
    if (!focus || typeof entry.name !== "string" || entry.name.trim() === "") continue;
    seen.push({ name: entry.name.trim(), focus: focus });
    if (seen.length === MOST) break;
  }
  // The names and boxes, never the picture: enough to tell on the glasses
  // whether a wrong match began here or at the shop look-up.
  const pct = (v: number) => Math.round(v * 100);
  print("DressGemini: " + (seen.map((g) => `${g.name} at ${pct(g.focus.x)},${pct(g.focus.y)} size ${pct(g.focus.w)}x${pct(g.focus.h)}`).join("; ") || "nothing to wear"));
  return seen;
}

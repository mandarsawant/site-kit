import { describe, expect, it } from "vitest";
import {
  compareAlt, faqId, figureHash, figureIdsIn, peopleAlsoAskLinks, slugify, stepPathAlt, tilesAlt,
} from "../src/article.js";

describe("FAQ ids and People also ask", () => {
  it("slugs questions into stable ids", () => {
    expect(slugify("Do guides need a sign-off?")).toBe("do-guides-need-a-sign-off");
    expect(faqId("Do guides need a sign-off?")).toBe("faq-do-guides-need-a-sign-off");
    expect(slugify("x ".repeat(40))).not.toMatch(/-$/);
    expect(slugify("x ".repeat(40)).length).toBeLessThanOrEqual(60);
  });
  it("gives a question with no a-z letters an id anyway", () => {
    expect(faqId("क्या है?")).toMatch(/^faq-[0-9a-f]{8}$/);
  });
  it("links each question to its FAQ first, then to a ## heading with the same words", () => {
    const links = peopleAlsoAskLinks(
      ["How long should an FAQ answer be?", "What goes in the short-answer box?", "Is this answered anywhere?"],
      [{ q: "How long should an FAQ answer be?" }],
      [
        { depth: 2, slug: "what-goes-in-the-short-answer-box", text: "What goes in the short-answer box?" },
        { depth: 3, slug: "is-this-answered-anywhere", text: "Is this answered anywhere?" },
      ],
    );
    expect(links).toEqual([
      { q: "How long should an FAQ answer be?", href: "#faq-how-long-should-an-faq-answer-be" },
      { q: "What goes in the short-answer box?", href: "#what-goes-in-the-short-answer-box" },
      { q: "Is this answered anywhere?" },
    ]);
  });
  it("links the first question to the short-answer box when nothing else answers it", () => {
    const links = peopleAlsoAskLinks(["What is the main question?", "Another question here?"], [], [], "short-answer");
    expect(links).toEqual([{ q: "What is the main question?", href: "#short-answer" }, { q: "Another question here?" }]);
  });
  it("ignores case, apostrophes and punctuation when matching", () => {
    const [link] = peopleAlsoAskLinks(["What's a pull quote?"], [{ q: "whats a pull quote" }]);
    expect(link?.href).toBe("#faq-whats-a-pull-quote");
  });
});

describe("figures", () => {
  it("writes every word a figure shows as sentences", () => {
    expect(stepPathAlt({ n: 1, title: "Setup", steps: [{ label: "Open settings", note: "Top right" }, { label: "Paste the URL." }], outcome: "Connected" }))
      .toBe("Figure 1: Setup. 2 steps. 1. Open settings. Top right. 2. Paste the URL. Result: Connected.");
    expect(compareAlt({ n: 2, title: "Two plans", left: { title: "Free", items: ["Reads data"] }, right: { title: "Paid", note: "From the price page", items: ["Live prices"] } }))
      .toBe("Figure 2: Two plans. Two columns. Free: Reads data. Paid (From the price page): Live prices.");
    expect(tilesAlt({ n: 3, title: "Who sees what?", tiles: [{ title: "You", text: "Everything" }] }))
      .toBe("Figure 3: Who sees what? 1 tile. You: Everything.");
  });
  it("hashes a figure's words to 12 hex characters, the same every time", () => {
    expect(figureHash("Figure 1: Setup.")).toMatch(/^[0-9a-f]{12}$/);
    expect(figureHash("Figure 1: Setup.")).toBe(figureHash("Figure 1: Setup."));
    expect(figureHash("Figure 1: Setup.")).not.toBe(figureHash("Figure 1: Setup!"));
  });
  it("finds figure ids in an entry's body when id is the first prop", () => {
    const body = `<StepPath id="guide-steps" n={1} />\n<Tiles\n  id="guide-tiles" n={2} />\n<Compare n={3} id="late-id" />`;
    expect(figureIdsIn(body)).toEqual(["guide-steps", "guide-tiles"]);
  });
});

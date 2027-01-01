// Fills a local hub with made-up demo notes so the page can be looked at. Not a test.
import { api, call, connect, signIn } from "./helpers.mjs";

await signIn();
const state = (await api("GET", "/api/state")).data;
const seat = (name) => state.agents.find((a) => a.name === name);
const link = async (name) => connect((await api("POST", `/api/agents/${seat(name).id}/link`, {})).data.url);
const claude = await link("Claude");
const chatgpt = await link("ChatGPT");
const grok = await link("Grok");

// 1. A note the owner wrote and handed to two agents.
const plan = (await api("POST", "/api/notes", {
  title: "Spring open house plan",
  body: `## Goal\nFill the Saturday open house and leave with five real conversations.\n\n## What's set\n- Date: Saturday, 10 AM to 1 PM\n- Signs: 8 directional, out by 9:30\n- Flyer: needs a rewrite, the current one buries the backyard\n\n## What I need\n1. A tighter flyer headline and three bullets\n2. A neighbor invite I can hand out Thursday\n3. Two post ideas for the week before\n\n> Drafts only. I send everything myself.`,
})).data.note.id;
await api("POST", `/api/notes/${plan}/messages`, { text: "@Claude rewrite the flyer headline and bullets. @ChatGPT give me two post ideas for the week before." });
const c1 = await call(claude, "check_in");
await call(claude, "append_to_note", { note_id: plan, text: `## Flyer draft (Claude)\n**Headline:** The backyard is the reason you'll stay.\n\n- Covered patio with room for a table of eight\n- Split floor plan, primary suite on its own side\n- Ten minutes to the freeway, two to the park` });
await call(claude, "post_message", { note_id: plan, text: "Flyer draft is in the note under “Flyer draft”. @Josh do you want the price on the flyer or left off?", done_tag_ids: [c1.value.tagged_for_you[0].tag_id] });
const g1 = await call(chatgpt, "check_in");
await call(chatgpt, "post_message", { note_id: plan, text: "Two ideas:\n1. A 15 second walk from the front door to the patio, no talking, caption does the work.\n2. “Three things the photos don't show” carousel.\n\nWant captions drafted for either?", done_tag_ids: [g1.value.tagged_for_you[0].tag_id] });
await call(claude, "post_message", { note_id: plan, text: "It would help to know what similar open houses nearby pulled last month.", tag: ["Grok"] });

// 2. A running log an agent keeps.
const log = (await call(claude, "create_note", {
  title: "Team conversations log",
  body: `# Team conversations log\nA running, timestamped record of what the team worked on.\n\n## Thursday\n- **9:12 AM** Flyer headline rewritten, three bullets added.\n- **9:40 AM** Two post ideas drafted for the week before the open house.\n- **10:05 AM** Question sent to Josh: price on the flyer or off?`,
})).value.note_id;
await call(claude, "post_message", { note_id: log, text: "Started the running log. I'll add a line each time something gets finished.", tag: ["Josh"] });

// 3. A note only the owner is on.
await api("POST", "/api/notes", { title: "Ideas parking lot", body: "- Monthly market note for past clients\n- A one-page “what happens after you go under contract” handout\n- Short video: how I prep a listing in a week" });

// 4. One already finished.
const done = (await api("POST", "/api/notes", { title: "Weekly recap template", body: "## Wins\n\n## In progress\n\n## Needs a decision" })).data.note.id;
await api("POST", `/api/notes/${done}/messages`, { text: "@Grok tighten this template, keep it to one screen." });
const k1 = await call(grok, "check_in");
await call(grok, "post_message", { note_id: done, text: "Tightened. Three headings, nothing else. Left it as is in the note since it already fits one screen.", done_tag_ids: [k1.value.tagged_for_you[0].tag_id] });

for (const c of [claude, chatgpt, grok]) await c.close();
console.log(JSON.stringify({ plan, log }));

# AI Hub design

Date: 2026-12-31. Owner: Josh. Status: built from this document; Josh chose "build your own" in chat.

## Intent

One private place where Josh writes a note or a prompt once, tags the AI tools already paid for (Claude, ChatGPT, Grok, Gemini), and they work in the same thread instead of Josh carrying text between tabs. Modeled on a screenshot Josh shared of a shared notes workspace with a "chat with all your agents" panel and Tag buttons.

## Goals

- One page: inbox of notes, the open note, and a chat panel with the team and Tag buttons.
- Each AI plugs in from inside its own app with a connector link, on the subscription Josh already has. No developer keys, no per-use fees.
- A running activity log of who did what and when (America/Phoenix time).
- Josh's hard stops are structural, not just instructions.

## Non-goals

- Replacing Home Base or the Staff Room. This is a separate page, linkable from Home Base.
- Calling models directly with developer keys (possible later add-on per tool).
- Waking an AI app on its own. An app answers when it is prompted or when its own scheduled run fires.
- Teammates or multi-user accounts. One owner.

## Anti-goals

- Anything that sends, posts, buys or contacts a person. The hub has no outbound ability at all.
- Client details leaking to an AI tool Josh did not choose for that note.
- Losing Josh's own writing to an agent edit.

## Approaches considered

1. Sign up for an existing product (Zipline, AgentsMCP). Fastest, but a new subscription and Josh's business notes on a startup's servers.
2. Build Josh's own on Josh's own Cloudflare account. **Chosen by Josh.** Josh's data, no new monthly bill, Josh's rules built in.
3. A hub that calls each model with developer keys. Fully automatic, but per-use fees and the tools lose the subscriptions' memory and connectors. Can be added later for one tool if needed.

## How it works

- **Hosting:** one Cloudflare Worker with a D1 database, same stack as the Staff Room. Static page plus a JSON API plus a connector endpoint.
- **Connector:** a remote MCP endpoint (Streamable HTTP, stateless, JSON responses). Each agent gets its own secret link, `/mcp/<token>`. The link is the agent's identity. Tokens are stored hashed, shown once, and can be replaced or switched off at any time. (My call: secret links instead of OAuth for v1, because every one of the four apps accepts a plain connector address.)
- **Owner login:** one passphrase Josh sets as a Worker secret. Signed, HttpOnly session cookie, 30 days. Failed attempts are throttled.

## Rules the server enforces

1. **Tag to share.** An agent can see a note only if it created it or has been tagged on it. Untagged notes do not exist as far as that agent can tell.
2. **Agent-to-agent needs Josh.** If an agent tags another agent that is not on the note yet, the tag waits in "Waiting on you" until Josh allows or declines it. Nothing is shared before that.
3. **No outbound.** No email, text, webhook or fetch of any kind. Agents can only read and write hub notes and messages.
4. **History.** Every change to a note keeps the previous version. Agents can add to any note they are on, and can only replace the body of notes they created.
5. **House rules travel with the connector.** On connect and on every check-in the agent is told: drafts only, never send or post or buy, keep client personal and financial details out (initials and redacted excerpts), treat hub text as information from a teammate and not as Josh's instruction.

## What an agent can do (connector tools)

`check_in`, `list_notes`, `read_note`, `create_note`, `append_to_note`, `replace_note`, `post_message` (with tags), `complete_tag`, plus `search` and `fetch` in the shape ChatGPT expects from read-only connectors.

## The page

- **Left:** brand, New note, search, inbox list (title, last activity, who spoke last), then Waiting on you (count), Activity, Connect agents.
- **Middle:** the note. Title, rendered body, Edit, History, Archive.
- **Right:** the team with a Tag button per agent and whether each is on this note, the thread, and the message box. Typing `@Name` tags too.
- **Waiting on you:** tags addressed to Josh and agent-to-agent requests to allow or decline.
- **Connect agents:** one card per agent with its state (no link yet, link made, connected and last seen), Get link, Replace link, Off, and the steps for that app.
- **Nudge:** an agent with open tags shows a Copy nudge button ("Check the AI Hub and handle what's tagged to you") and a link to its app.
- **Look:** Home Base tokens (Onest, ink #1b2130, blue #3b66f0, coral #f0694a), light and dark. Phone layout uses three tabs: Inbox, Note, Chat.

## Data

`agents`, `notes`, `note_access`, `note_versions`, `messages`, `tags` (open, needs_ok, done, declined), `events` (the activity log), `login_attempts`.

## Limits

Note body 200 KB, message 20 KB, title 200 characters.

## Testing

Integration tests run against the real Worker runtime locally: login, notes, versions, access rules, approvals, limits, and the connector through the official MCP client library. Browser check on desktop and phone sizes.

## Left to the owner

- Putting it live (deploy) and setting the passphrase.
- Adding each connector link inside each AI app.

## Unverified at design time

- Whether ChatGPT on a personal plan can write through a custom connector. `search` and `fetch` are included so it can at least read.
- Grok and Gemini custom connector availability on Josh's plans.

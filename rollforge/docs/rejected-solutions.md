# Rejected solutions

Tried or considered and dropped. Do not bring one back without new evidence; say what changed if you do.
The fuller reasons are in `docs/decisions.md`.

| Rejected | Why |
|---|---|
| Blending keyframes straight between poses | Limbs passed through the partner. A whole clip is planned around both bodies instead |
| Correcting collisions frame by frame | Jumps, and it cannot choose a way round the other body |
| Checking contacts against bones only | Sleeves and trousers are thicker than the bone shapes, so "clean" hands were inside cloth |
| Solving a grip anew each frame, or from the last frame | It flickered, or it drifted. One grip per hold, moved with the bone |
| "No overlap" as proof of a hold | A choke can leave the neck with nothing overlapping. Contacts are declared and checked |
| "A hand near a forearm" as proof of a figure-four | A lock that closed nowhere passed. Named places, and which side of the arm it goes |
| A 2 cm tolerance for "forearm under the upper arm" | The planner lost the threading path on most body pairs |
| Planning for every pair of heights (or a 9 % height limit) | Grips went wrong at other sizes and nobody could check every pair. Both partners are drawn at one height |
| Painting a whole limb red to highlight it | One athlete's arm read as part of the other; a pink patch showed through. Outline instead |
| Attacker and defender views through their own eyes | The screen was one face at arm's length |
| A fixed camera distance and angle | Athletes too small, details hidden |
| A ruled grid of tatami, and the yellow-green grid room | Read as graph paper; the owner called it dated |
| Invented animations for mistakes | Would be fabrication. Mistakes are text until one can be shown truthfully |
| Downloaded models, textures, motion capture or paid services | Licence risk, size and privacy; all shapes are generated in code |
| A cloud AI coach, accounts, sync, social feed, leaderboards | Privacy rules; no clear demand in the research |
| A new bottom tab for the study screens | Five tabs already fill a phone |
| Rewriting old sessions with possibly inflated counts | A typed number looks the same; only the user can tell |

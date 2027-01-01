# Release review 2 (1 January 2027)

Build reviewed: commit 873c87f. Web build on :4173, phone-page build on :4175, 390×800, software WebGL.
No instructor has reviewed this content.

## Verdict: not ready for the owner's personal use

One thing blocks it: the new elbow-knee mount escape demo shows straight arms and no elbow-knee connection. Fix it or take it
out. The P2 items are small and worth fixing in the same pass. No P0.

## Earlier review, re-checked

| Item | Now |
|---|---|
| P1-1 Americana: no tap | Fixed. The free hand strikes the attacker's thigh at 7.72 and 8.24 s and stays there; visible in the default view. |
| P1-2 Few moves in 3D | Partly. Four technique demos and five positions. One submission, one escape (see P1), no sweep or takedown. |
| P2-1 AI coach and legality | Fixed in the prompt: IBJJF notes included (ankle lock illegal at white belt), and no legality claim without a note. Tested with a stub only. |
| P2-2 Home and Coach disagree | Mostly fixed. Home, the Coach tab and Before class agree. Progress → Coach does not (P3). |
| P2-3 Nothing for a new user | Fixed. |
| P2-4 Americana finish hidden | Partly. Clear in the default view, hidden in several others (P3). |
| P2-5 Knee slide | Fixed. |

## P1

**Elbow-knee mount escape demo** (`src/demos/mountEscape.ts`, `mountEscapeKeys.ts`; Lab → elbow-knee mount escape)

- The elbow never meets the knee. Defender's elbow to own knee, joint centres: never under 31 cm (left) or 38 cm (right).
  The record says "Bring your elbow and knee together" (`src/data/techniques/batch1.ts`, record at line 769).
- Step 3 says "Hold their knee with your elbow and forearm and shrimp your hips away". The left arm straightens out along the
  mat past their knee, no knee control is visible, and the hips move about 5–6 cm.
- The arms lock almost straight (about 6° of bend) at 5.3–5.7, 7.0–7.5, 14.4–15.5 and 17.2–18.5 s. In the last span both
  hands reach straight up at the attacker's face from closed guard. The record's own common mistake is "Straightening the
  arms, which offers an armbar" (line 798). A white belt would copy this.
- `mountEscape.test.ts` only checks leg against leg, so none of this fails a test.

Fix: keep both elbows bent and by the ribs, put the elbow on the thigh or knee during the shrimp with a visibly longer hip
escape, and add tests for elbow bend and elbow-to-knee distance. If that cannot be done well, remove the demo.

## P2

1. **Demo camera hides the frame** (steps 1 and 5, `mountEscape.ts:18`, `:27`). The view is from the head end and the attacker's
   head and torso cover the hand on the hip, which is what the cue is about. Fix: a side or low view for those steps.
2. **Weekly objective counts getting mounted as working on it** (Before class; `src/logic/training.ts:281-292`). "1 of your 2
   mat sessions this week included it", where that session only recorded being stuck and caught in mount, with no escape
   technique. Fix: count only sessions that record a technique for the focus.
3. **Clock choke, `batch5.ts:726`:** "Reach over or under their chin". Over the chin puts the forearm across the face or jaw and
   invites a neck crank. The cited pages say over the far shoulder (BJJ Atlas) or across the throat with the thumb in (Grapplearts).
   Fix: "Reach over their far shoulder and under their chin, thumb inside the far collar."
4. **Loop choke, `batch5.ts:934`:** "Their head must be below their hips or close to it." None of the three cited pages says this,
   and it hardly happens in closed guard. They say to pull the head down and forward. Fix: say that.
5. **Side control triangle, `batch5.ts:1905-1907`:** wrong or unclear arm and leg. The summary calls the far arm "trapped" (outside),
   then step 6 says "move the trapped arm across". The cited page (Grapplearts) passes the arm across your belly after the far
   wrist has been left behind, so it reads as the inside (near) arm. It also specifies the **bottom** leg; the app says "your leg".
   Fix: name the near arm and the bottom leg.
6. **Standing guillotine defence, `batch5.ts:2358`:** "reach the arm on that side over their shoulder". No side has been named.
   This is a blue-level defence. Fix: "reach your free-side arm over the shoulder of their choking arm", after an instructor or a
   written source confirms the wording. The cited page's text says only "arm-over-the-shoulder".

## P3

- `batch5.ts:219` Seoi nage step 4 does not say the lapel hand stays on in the two-grip throw, so both versions read as one-arm.
- `batch5.ts:24` D'Arce and anaconda say "ask how your event treats it in youth divisions". The app's own research has IBJJF
  banning the arm triangle at ages 4–15. State that.
- `batch5.ts:2070-2071` Mounted triangle does not say which shin goes behind the neck (cited BJJ Atlas: the leg opposite the
  trapped arm).
- `batch5.ts:2113` "Usually the locking side goes underneath you" is not on the cited BJJ Atlas body triangle page, which picks the
  side opposite the over-arm.
- Crucifix (`batch5.ts`, id `crucifix`) invites a choke while the partner has no free hand, without the limp-partner warning the
  choke records carry. The verbal or foot tap warning is there.
- Escape demo: step 5 "Turn the other way" only reaches about flat by 11.4 s; the turn happens in step 6. "A small bridge first"
  is not shown. Small overlaps remain (attacker's upper arm about 6 cm into defender's near 12 s; defender's left forearm
  flicks at 14.1 s, mostly hidden). No leg passes through a leg. Half guard and the closed guard finish read correctly.
- Americana: finish hidden from the front, iso and left views; attacker's upper arm sits 6–8 cm inside the partner's; "Grip
  close-up" at 1.0 s shows mostly the attacker's back.
- Side control to mount: a hand spins at 1.1 s and the defender's forearm dips about 2 cm into the attacker's hips at 1.2 s.
- Progress → Coach (`#/progress/coach`, the Coach tab's "All") leads with a different item from the Home focus and does not show
  the focus.
- Home says "Read Elbow-knee mount escape" although it now has a 3D demo. With one log, "Nothing is rated yet" and
  "0 techniques are marked introduced or better" still show.

## What was checked in the 66 new records

34 compared with their cited pages: the neck and arm submissions, all ten takedowns, and a set of defences, escapes and leg
positions. The other 32 were read for sense only. No wrong side found in the takedowns. The IBJJF notes sampled agree with
`docs/research/rulesets.json` and `rules-and-curriculum.md`.

## Not checked

- A real phone, real-time smoothness, or a real AI model.
- The official rule book itself (compared with the repo's research copy only).
- Videos. Several Grapplearts pages keep the detail in a video; only their text was compared.
- Wikipedia's Seoi nage page refused the fetch (HTTP 429).
- The other 32 records against their sources.
- Whether the technique content is right on the mat: that needs a qualified instructor.

## Second pass: the other 32 records (code at dd4112d)

All 32 are now compared with the text of their cited pages (videos not watched), which closes that line under "Not
checked". Two faults in `batch5.ts`, and one wrong-side fault on the Positions screen that also hits three records from the
first pass (I missed it then). No other fault that a cited page settles. No code or data changed.

### 1. `sit-out`: wrong side

`src/data/techniques/batch5.ts`, step 2.

- Now: `'Post on one hand and lift the knee on the other side.',`
- Use: `'Post on one hand, take the other off the mat and lift the knee on the posting side.',`
- BJJ Atlas, turtle escapes: "Post same-side hand on mat" and "Kick same-side leg back and under your body".
  Jitsu IQ, sit-out: "Post one hand on the mat while framing against your opponent with the other to create space."

### 2. `bow-and-arrow-escape`: wrong end position

Same file.

- Now: `endPosition: 'side-control',` (this record)
- Use: `endPosition: 'half-guard',`
- Grapplearts: "going from having an opponent on your back to being on top in his half guard is definitely a huge step up in
  the positional hierarchy of BJJ."
- Make this with fix 3, or the screen will say "half guard, bottom".

### 3. Four escapes that end on top say "bottom"

Learn, Positions shows "Leads to ..., bottom" for these. `resultOf` (`src/logic/positionExplorer.ts`) gives every escape
"bottom" unless `END_SIDE` says otherwise. Confirmed by running `explorePosition`.

| Record | Shown now | The record's own steps | Cited page |
|---|---|---|---|
| `front-headlock-escape` | back control, bottom | "circle behind" | Evolve University: "place your chest on their back for control and take the back mount" |
| `hitchhiker-escape` | side control, bottom | "Come up on top" | Grapplearts: "you're safe from the submission and past the guard" |
| `crucifix-escape` | side control, bottom | "Drive in on top into side control." | Grapplearts: "drive yourself into cross side position" |
| `bow-and-arrow-escape` | side control, bottom | "come up on top" | Grapplearts: the sentence in fix 2 |

In `src/data/positionGuide.ts`, now:

```
  'guard-pull': 'bottom',
};
```

Use:

```
  'guard-pull': 'bottom',
  'front-headlock-escape': 'top',
  'hitchhiker-escape': 'top',
  'crucifix-escape': 'top',
  'bow-and-arrow-escape': 'top',
};
```

# ROLLFORGE competitive analysis

Competitive research for ROLLFORGE (working name): an installable, mobile-first PWA for personal Brazilian Jiu-Jitsu training that combines interactive 3D paired-athlete technique demos, a belt/stripe curriculum, a technique encyclopedia, a training journal, spaced-repetition skill retention, tactical game trees, a local rules-based coach, analytics and competition tools.

---

## 1. Method, date and sources

### 1.1 Date and scope

- Research date: **27 December 2026 (UTC)**. Every price, rating, download count and version below was read on that date unless a different date is given.
- Only public pages were read: official sites, App Store and Google Play listings, public review pages, and third-party review articles. No paid content, private API, login-gated area, asset or source code was accessed.
- No app was installed or run. Everything about in-app behaviour comes from store descriptions, release notes, public reviews and marketing pages.

### 1.2 How to read this document

- **Verified** means the fact was read on a public page; the URL follows it.
- **Inferred** means reasoning from descriptions, release notes or reviews. Every such statement is labelled "Inferred".
- **Reported by a third party** means the fact comes from a review site or a competitor's marketing page, not the product's own page. These are flagged because several of those sources sell a competing app or earn affiliate commission.
- Two reading methods were used, and they differ in how exact the quotes are:
  - *Direct page text*: the listing HTML was fetched and its description, release notes and reviews were read as written. Quotes from these are verbatim.
  - *Summarised fetch*: the page was read through a fetch tool that returns a summary. Short quoted phrases are as the tool returned them; longer wording is paraphrased.
- Reviewer usernames are omitted. Reviews are cited by store, date and URL.

### 1.3 What could not be opened

| Target | Result |
|---|---|
| Reddit (r/bjj), including a search restricted to reddit.com and a public mirror | Blocked for this session's fetch and search tools. **No Reddit thread was read.** Community sentiment below comes only from store reviews and review articles. |
| YouTube demo descriptions | Not opened. Nothing in this document comes from YouTube. |
| `flowroll.app` | Host did not resolve from this session. FlowRoll's own website was not read. |
| `hevyapp.com` pricing page | HTTP 403. Hevy prices come from its App Store and Google Play listings. |
| `whoop.com` membership page | HTTP 403. WHOOP prices come from secondary articles and are flagged. |
| `outlierdb.com` | Only the page title was returned ("BJJ Match Analysis & Training Database"). Features and pricing not verified. |
| `submeta.io/game-plan` | HTTP 404. "Game Plan" is confirmed only as a navigation item. |
| BJJFlowCharts App Store page | HTTP 404 on the URL tried. Not assessed. |
| Several App Store pages (BJJCraft, Kimura, TapTheory iOS) | Rate-limited (HTTP 429). Not assessed from Apple; TapTheory is covered from Google Play. |
| Google Play review totals for Kurobi, Marune, RookFlow, GrappleTree, Rollbook, Jits AI, Beyond the Mat | The listing showed no star rating or review count (too few ratings). |

### 1.4 Products named in the brief that were not found

- **Grapple Journal**, **Roll Record**, **iRollBJJ**: no app with these exact names appeared in search. Similarly named apps exist (GrappleKit, Grapply, RollJournal, Rollbook, Roll BJJ) but none was confirmed as the intended product. Not assessed.
- **Gold BJJ** (as an app): no app found. Not assessed.
- **Mat Time**: an app named *MatTime: BJJ Reel to Drill* was found and is covered in 2.9. A second app, "BJJ Time Tracker: Mat Time", appeared in search results only and was not opened.
- **Grapla**: only a Product Hunt page was read (2.9). The App Store ID that search associated with it resolved to a different app, *grapl*.

### 1.5 Sources actually opened

BJJ training, journal and 3D apps

- FlowRoll, App Store: https://apps.apple.com/us/app/flowroll-bjj-training-pal/id6748845376
- FlowRoll, Google Play: https://play.google.com/store/apps/details?id=com.flowroll.app&hl=en_US&gl=US
- Kurobi, official site: https://www.kurobiapp.com/
- Kurobi, technique index: https://www.kurobiapp.com/techniques
- Kurobi, sample technique page: https://www.kurobiapp.com/techniques/darce
- Kurobi, comparison page (own marketing): https://www.kurobiapp.com/best-bjj-apps
- Kurobi, App Store: https://apps.apple.com/us/app/kurobi-bjj-techniques-in-3d/id6773536053
- Kurobi, Google Play: https://play.google.com/store/apps/details?id=com.kurobiapp.app&hl=en_US&gl=US
- RookFlow, Google Play: https://play.google.com/store/apps/details?id=com.ghostroboticslab.rookflow&hl=en_US&gl=US
- RookFlow, App Store: https://apps.apple.com/us/app/id6804788233
- Beyond the Mat, Google Play: https://play.google.com/store/apps/details?id=com.bsprt.btm&hl=en_US&gl=US
- Marune, App Store: https://apps.apple.com/us/app/marune/id1405069801
- Marune, Google Play: https://play.google.com/store/apps/details?id=social.marune.varsalus&hl=en_US&gl=US
- BJJBuddy, App Store: https://apps.apple.com/us/app/bjjbuddy-bjj-tracker-journal/id1063025257
- BJJBuddy, Google Play: https://play.google.com/store/apps/details?id=com.ranknoodle.bjjbuddy2&hl=en_US&gl=US
- BJJ Notes, App Store: https://apps.apple.com/us/app/bjj-notes-progress-tracker-app/id6474161419
- BJJ Notes, Google Play: https://play.google.com/store/apps/details?id=br.com.forbeck.software.bjjnotes&hl=en_US&gl=US
- BJJ Notes, official site: https://bjjnotes.app
- BeltChecker, official site: https://beltchecker.com/
- Post Black Belt, App Store: https://apps.apple.com/us/app/id1673061463
- Rollbook, Google Play: https://play.google.com/store/apps/details?id=app.rollbook&hl=en_US&gl=US
- Jits AI, Google Play: https://play.google.com/store/apps/details?id=ai.jits.app&hl=en_US&gl=US
- TapTheory, Google Play: https://play.google.com/store/apps/details?id=com.mycompany.taptheory&hl=en_US&gl=US
- GrappleTree, Google Play: https://play.google.com/store/apps/details?id=app.grappletree&hl=en_US&gl=US
- MatTime, App Store: https://apps.apple.com/us/app/id6746372577
- grapl, App Store: https://apps.apple.com/us/app/id6761396034
- Grapla, Product Hunt: https://www.producthunt.com/products/grapla/reviews?page=2

Instructional platforms

- Submeta, home: https://submeta.io/
- Submeta, course index: https://submeta.io/courses
- Submeta review (affiliate site): https://bjjmore.com/submeta-review/
- Submeta review (independent blog, 2024): https://hooshmand.net/?p=6804
- Grapplers Guide (redirects to The Guide Sites): https://theguidesites.com/grapplers-guide/
- The Guide Sites, Google Play: https://play.google.com/store/apps/details?id=com.theguidesites.app&hl=en_US&gl=US
- Grapplers Guide review: https://bjjmore.com/grapplers-guide-review/
- Three-way comparison: https://bjjmore.com/bjj-fanatics-vs-submeta-vs-grapplers-guide/
- BJJ Fanatics, App Store: https://apps.apple.com/us/app/bjj-fanatics/id1530956257
- BJJ Fanatics, Google Play: https://play.google.com/store/apps/details?id=com.infinixsoft.bjj&hl=en_US&gl=US
- BJJ Fanatics, Trustpilot: https://www.trustpilot.com/review/bjjfanatics.com
- Jiu Jitsu X, App Store: https://apps.apple.com/us/app/jiu-jitsu-x/id1574399775
- BJJ Mental Models, home: https://bjjmentalmodels.com/
- BJJ Mental Models, database: https://bjjmentalmodels.com/database
- BJJ Mental Models review: https://bjjmore.com/bjj-mental-models-review/
- Digitsu, App Store: https://apps.apple.com/us/app/id6448546329
- Outlier Database, newsletter post: https://outliermatminute.substack.com/p/outlier-database-search-page
- Outlier Database, home (title only): https://outlierdb.com/

Market round-ups (each written by a competing app's maker; treated as third-party)

- https://traintomo.com/blog/best-bjj-apps/ (dated 11 Nov 2026)
- https://blog.grapplingaiapp.com/posts/best-bjj-apps-2026/ (updated 11 Jan 2026)

3D instruction products

- Complete Anatomy, Google Play: https://play.google.com/store/apps/details?id=com.a3d4medical.completeanatomy&hl=en_US&gl=US
- Complete Anatomy, App Store: https://apps.apple.com/us/app/id1054948424
- Complete Anatomy, store: https://store.3d4medical.com/
- Muscle & Motion: Strength, Google Play: https://play.google.com/store/apps/details?id=air.com.musclemotion.strength.mobile&hl=en_US&gl=US
- Muscle & Motion: Strength, App Store: https://apps.apple.com/us/app/id1302056349
- MoveSensei: Learn Judo, App Store: https://apps.apple.com/us/app/id1463011556

Fitness and performance apps

- Strava, subscription page: https://www.strava.com/subscription
- Strava, Google Play: https://play.google.com/store/apps/details?id=com.strava&hl=en_US&gl=US
- Hevy, App Store: https://apps.apple.com/us/app/hevy-workout-tracker-gym-log/id1458862350
- Hevy, Google Play: https://play.google.com/store/apps/details?id=com.hevy&hl=en_US&gl=US
- Strong, App Store: https://apps.apple.com/us/app/strong-workout-tracker-gym-log/id464254577
- Strong, Google Play: https://play.google.com/store/apps/details?id=io.strongapp.strong&hl=en_US&gl=US
- WHOOP, Google Play: https://play.google.com/store/apps/details?id=com.whoop.android&hl=en_US&gl=US

---

## 2. Product profiles

### 2.1 FlowRoll - BJJ Training Pal

**What it is.** A personal technique library and training-session log with analytics, a social feed, an AI coach and, since late 2026, 3D technique animation guides.

**Platforms.** iPhone (iOS 16.4+), also listed for Apple-silicon Mac and Apple Vision; Android. Verified: App Store and Google Play listings above. A reviewer asked for a desktop version and the developer replied that one "will be developed at some point over the coming months" (App Store review dated Jan 26, 2026).

**Pricing (verified 27 Dec 2026).**

- Free download. Free tier is capped at 20 techniques: "(20 Max, paid Pro version required for unlimited techniques)". App Store description.
- App Store in-app purchases: Monthly Pro $9.99; Weekly Pro $9.99; 6 Month Pro $49.99; Annual Pro $59.99; Annual Pro "Special" $34.99; Lifetime $129.00. 7-day free trial.
- Google Play: in-app purchases "$9.99 - $129.99 per item".
- Conflict: Kurobi's comparison page states FlowRoll Pro is "$12.99/mo, $59.99/yr, or $79.99 lifetime". That does not match the App Store list read on the research date; the store listing is treated as correct.

**Ratings.** App Store 4.9 from 837 ratings (summarised fetch). Google Play 4.9, 1.43K reviews, 10K+ downloads, updated Dec 16, 2026 (direct page text).

**Verified features.**

- Personal technique library organised by type "(Submission, Sweep, Pass, Escape etc)" with custom tags, notes and links. App Store description.
- Google Play description adds "drilling counts, and success indicators" per technique and the type list "Submission, Sweep, Pass, Escape, Takedown, Defense". Google Play.
- "Smart import of techniques from your existing BJJ notes". Both listings.
- Session logging: gi or no-gi, submission counts, satisfaction rating, linked techniques. App Store description.
- Analytics and charts; "Full analytics requires paid Pro version". App Store description.
- Search by "name, category, position, or notes"; session filters by date, type or satisfaction. Both listings.
- Social: sharing sessions, following, comments, leaderboards. App Store description.
- "Offline-first design" and "Export your data anytime". Both listings.
- Pro unlocks "unlimited techniques, advanced analytics, full achievements & challenges, upload images/videos to techniques". App Store description.
- Release notes (App Store version history, 2026): "Systems: Build your own flow charts" (2.5.0, Feb 9); "Share from TikTok" (Feb 17); "AI Voice Training Session Logger" and "Bulletin board" (2.8.0, Apr 1); "Add positions to submissions & taps", "Light mode", "Import / Export improvements" (2.9.0, May 5); "Weekly Reports" and "Onboarding Tutorial" (2.10.0, May 29); "AI Coach", "Gyms", "Language support" (2.11.x, Jul); "AI Coach improvements" and a "UI Revamp" (2.13.0, Sep 25); **"3D Technique Animation Guides"** (2.15.0, Nov 19, repeated through 2.16.1, Dec 18); "Log your competitions: medals, division, gi or no-gi and your match record" (2.16.x, Dec).
- 13 languages. App Store listing.

**Inferred functionality.**

- Inferred: the 3D guides are a new, secondary feature rather than the core of the product. Evidence: the store descriptions do not mention 3D at all; it appears only in release notes from Nov 2026. Kurobi's comparison page says "3D guides are new and their coverage is unclear" (third party, competitor).
- Per the project brief (not independently verified here): the onboarding shows two segmented capsule mannequins, red and blue, with sphere heads, on a grid floor, with a step-dot scrubber and the headline "Never forget a BJJ technique again!". Inferred from that description: the 3D style is abstract and schematic, with discrete keyframe steps rather than continuous motion capture.
- Inferred: the technique library is user-built, not a supplied encyclopedia. Evidence: the descriptions talk about building "your personal database"; a reviewer mentions "in app videos" as a side resource (App Store review, Mar 16, 2026) and a Play reviewer is summarised by search results as saying videos send you to YouTube.
- Inferred: the AI coach needs a network connection, so "offline-first" covers logging and the library only. A reviewer notes approvingly that "the AI use is fully optional" (App Store review, Jan 26, 2026).

**User journey, navigation, onboarding (observable).**

- An onboarding tutorial exists (release note 2.10.0, May 29, 2026).
- A paywall appears during or right after the tutorial, and a rating prompt appears early. Verified from a Google Play review dated Dec 13, 2026: "haven't even left the tutorial ... and they're begging me to rate them" and "you just get to the menu where you're choosing a subscription and then swipe down".
- Inferred main areas, from descriptions and release notes: technique library, sessions, analytics/profile, community feed and leaderboards, systems (flow charts), gyms, AI coach.

**Technique organisation.** By type (submission, sweep, pass, escape, takedown, defense), position, custom tags; user-authored notes and links; a "technique web" / mind map and user-built "Systems" flow charts.

**Journal, progress, analytics.** Session log with satisfaction stars, submissions and taps with positions, weekly reports, achievements and challenges, competition log. Full analytics is paid.

**3D or video approach.** User-attached images, videos and links (Pro); 3D technique animation guides added Nov 2026.

**Retention mechanics.** Social feed, follows, comments, leaderboards, achievements and challenges, weekly reports. Verified from descriptions and release notes. No spaced-repetition feature is mentioned on any page read.

**Common complaints (quotes, with source).**

- Free tier too small: "You only get access to 20 techniques, which isn't nearly enough. You're better off using a notes app to keep track of everything." Google Play review, Jul 22, 2026.
- Paywall and rating prompt: "you'd think they'd have a button that says 'continue without subscribing'". Google Play review, Dec 13, 2026.
- Technique web does not scale: "The web gets very crowded at 100 nodes"; the same reviewer asks for "directional arrows, custom positions, a larger web and nodes that you can move around". App Store review, Jan 26, 2026.
- Desktop: "a computer port of this app, as there are times where it would be more useful on desktop". Same review.
- Entirely manual, "no automation or learning recommendations" (third party, a competing app's blog, Jan 2026; predates the AI coach release notes).

**What makes it valuable.** It solves the most common stated problem, forgetting what was taught, with fast capture and a personal library. Reviewers praise it for exactly that: "I always forget my moves which makes this app so amazing" (App Store review, 12/19/2025) and "A great app for beginners in BJJ who struggle to recall techniques" (Google Play review, Dec 22, 2026). High ratings and a fast release cadence.

---

### 2.2 Kurobi: BJJ Techniques in 3D

**What it is.** The closest existing product to ROLLFORGE's 3D concept: a supplied library of 580+ techniques shown with two 3D figures, plus written guides, a training log and simple "what to drill next" analytics.

**Platforms.** iPhone (iOS 16.4+) and Android. English, Spanish, Portuguese. Verified: official site and both store listings.

**Pricing (verified 27 Dec 2026).**

- Subscription only: "Kurobi requires a Kurobi Pro subscription." 14-day free trial for eligible new subscribers. Google Play description.
- Kurobi Pro Monthly $9.99; Kurobi Pro Yearly $97.99. App Store in-app purchase list. Google Play shows "$9.99 - $99.99 per item".
- No free tier after onboarding. The developer confirms in a review reply: "there's no free version ... onboarding lets you try one technique before the plan screen." App Store, reply dated Dec 13, 2026.

**Ratings.** App Store 4.3 from 3 ratings. Google Play: 1K+ downloads, no rating shown, updated Nov 26, 2026. Version 3.0.0 released Nov 3, 2026 after a "Complete redesign" in 2.0.0 (Sep 2026). Very new.

**Verified features.**

- "Explore 580+ Brazilian Jiu-Jitsu techniques in 3D." The technique index is titled "589 Techniques by Goal". Google Play; https://www.kurobiapp.com/techniques
- Viewer: "Rotate the 3D view, scrub through the movement and switch between top and bottom. Follow the blue fighter". Google Play. The site adds "Turn the camera", "Flip sides", stepping "one move at a time", and a full-screen mode. https://www.kurobiapp.com/
- Written guide per technique with the headings "Setup", "The move", "Finish", "Key details", "Common mistakes", "Instructional videos". https://www.kurobiapp.com/techniques/darce
- "Most also include selected instructional videos"; "Instructional videos require internet and may open in YouTube." Google Play.
- Linked follow-ups: "the 'What's next' and 'If they block' sections take you straight to another technique". Google Play.
- Browse by eight goals: "submissions, back takes, control, guard passes, defence, escapes, sweeps and takedowns". Search "by technique names and common aliases in English, Spanish or Portuguese". Google Play.
- Collections, and "the crate" which surfaces "a technique you have not tried or revisit one getting rusty". Google Play.
- Log: "what you drilled, rolled and competed", notes, "flag problems to revisit", voice notes, earlier notes shown when a technique is reopened. Google Play; official site.
- Analytics: "Compare the techniques you drill with the ones you use in rolls across eight goals." A "Gone cold" flag for techniques not logged in 30 days. Google Play; official site.
- Offline: "The technique library and training logs work offline; your logs sync when you reconnect." Google Play.
- Disclaimer: "a curated reference, not a complete one ... the 3D fighters are schematic. It supports your learning and does not replace qualified in-person instruction". Google Play.
- Sign in with Apple or Google is required. Official site.

**Inferred functionality.**

- Inferred: animations are keyframed poses of simplified figures (the site calls them "simplified figures", the listing "schematic"), with a scrub bar interpolating between steps, not motion capture.
- Inferred: "gone cold" and "the crate" are fixed-threshold recency rules, not a spaced-repetition scheduler. The pages mention a 30-day threshold and no review intervals.
- Inferred: there is no belt or stripe curriculum and no ordered learning path. The pages describe browsing by goal, collections and a random suggestion only.
- Inferred: no user-built game trees. "What's next" and "If they block" are editorial links between library entries.

**User journey, navigation, onboarding (observable).** Download, onboarding that shows one technique, then the plan screen (verified from the developer's review reply). After subscribing: explore by goal or search, open a technique, view in 3D, read the guide, save to a collection, log drilling or rolling, review "Your Game". The public website doubles as an SEO technique encyclopedia with one page per technique.

**Technique organisation.** Goal first (Submit, Escape, Sweep, Pass, Take down, Take the back, Control, Defend), then technique plus starting position ("from closed guard", "from side control"), with variations grouped under a parent (for example 11 ways to do the D'Arce, 19 triangle variations). "Also called" aliases per entry. Verified: https://www.kurobiapp.com/techniques (the page was read to roughly two thirds of its length; counts for Control and Defend were not seen).

**Journal, progress, analytics.** Per-technique history (how often, which side, when), drilled-versus-rolled breakdown across eight goals, problem flags, competition entries with event name and placing.

**3D or video approach.** Two schematic 3D figures, one blue (the one to follow), free camera, flip top/bottom, scrub and single-step. External instructional videos as a supplement.

**Retention mechanics.** "Gone cold" flag, "the crate" suggestion, collections for pre-class review. No streaks, social or leaderboards are mentioned; its own comparison page lists "no social or coach features" as a con.

**Common complaints.**

- Hard paywall: "currently soft locked looking at a single throw because I can't proceed without paying" and "$10 a month is steep". App Store review, Dec 11, 2026, titled "Good Concept Poor Execution".
- Launch reliability: "Can't sign in with my Apple ID"; the developer replied that the sign-in server "couldn't keep up" on Nov 5. App Store review, Nov 5, 2026.
- Praise for the idea: "The animation style makes it incredibly easy to visualize and understand each technique." Quoted on the official site as a Google Play review.

**What makes it valuable.** It proves that a supplied 3D library plus a log is a coherent product, and that users respond to the 3D idea ("Really cool concept"). Its weaknesses are access (no free tier, mandatory account) and depth of the learning loop, not the concept.

---

### 2.3 RookFlow: Grappling Map

**What it is.** A 3D position-and-transition map of grappling with drilling, a sparring simulation, spaced-repetition recall, game plans, a training log and timers. Conceptually the nearest match to ROLLFORGE's combination of 3D, game trees and spaced repetition.

**Platforms.** Android; iPhone and iPad (iOS 16+), also listed for Apple-silicon Mac and Apple Vision. English plus 10 languages. Verified: both listings.

**Pricing (verified 27 Dec 2026).** Free. The App Store page lists no in-app purchases; the description mentions a shop for cosmetic unlocks earned through points. "No account needed. No ads. No tracking." Google Play.

**Ratings.** Google Play 50+ downloads, no rating, updated Dec 23, 2026. App Store: not enough ratings to display. Tiny adoption so far.

**Verified features (all from the Google Play description unless noted).**

- "601 named jiu-jitsu positions and 1,813 moves between them, in an app that works with the radio off. A position is a place. A technique is a road."
- Techniques mode: "The moves out of the position sit under your thumb: tap one to try it, then drag it back and forth through its real keyframes." With "Handles" on, "pull a joint, take its move."
- Drill mode: "Moves on a loop, with a rep counter and a goal ... Half speed, mirrored, step by step." Voice call-outs of each move. Chains can be shared as a link or a video.
- Roll mode: "Two people sparring through the map, with rewind, saved moves and points."
- Recall: "Recall hides the next move and asks you for it ... Each rep grades itself by how fast you answered, and a spaced-repetition schedule (FSRS) says when the chain comes back. One reminder a day says what is due." A home-screen widget shows today's reviews and streak.
- Training log where "What you worked on lights up on the map, and what is going cold comes back to you."
- Game plans: "what you go for from a position, and what you switch to when they stop it, grown one move at a time."
- Timers ("seven in all"), a guided class structure, a standing/wrestling section, AR ("the mat stands on your own floor, at full size"), gamified levels.
- Data source: "The map is ... GrappleMap, in the public domain. We added 328 moves: 25 cut from Harmony4D's motion capture of real sparring".
- Privacy stance spelled out in detail, including exactly which anonymous signals leave the device and how to switch them off.

**Inferred functionality.**

- Inferred: figures are stick or dummy style (the description names render styles "Dummy, Stick or Shonen"), and the map is transition-centric with little written coaching detail per move. No description of key details, common mistakes or instructor-style cues was found.
- Inferred: no belt curriculum and no supplied encyclopedia text. The description mentions neither.
- Inferred: the gym-building metaphor ("It opens on a gym, and its rooms are doors") is the navigation model, which may be unfamiliar on first launch.

**User journey, navigation, onboarding.** Home is a gym whose rooms are features (mat, office for game plans, weights room for the log); rooms can be rearranged by long-press. No onboarding detail is published.

**Technique organisation.** A graph: positions are nodes, techniques are edges; search by name, tag or source.

**Journal, progress, analytics.** Log of classes, open mats and competitions, tied to the map; "going cold" resurfacing; points and levels.

**3D or video approach.** Real-time 3D with draggable keyframes, mirroring, half speed, AR placement.

**Retention mechanics.** FSRS-scheduled recall, one reminder per day, widget, streak, levels and cosmetic rewards.

**Common complaints.** None found: there are no public reviews yet.

**What makes it valuable.** It demonstrates that 3D, a transition graph, drilling loops and a real spaced-repetition scheduler can live in one offline, account-free app. Its open questions are content depth and discoverability, not architecture.

---

### 2.4 Beyond the Mat: Learn BJJ

**What it is.** A beginner course in "interactive 3D": one five-minute lesson a day followed by questions.

**Platforms.** Android verified. iOS not checked.

**Pricing (verified 27 Dec 2026).** Free with ads; "Every lesson is included on the free plan. Premium removes the daily limit". In-app purchases "$3.49 - $25.99 per item". Google Play, 1K+ downloads, updated Nov 30, 2026.

**Verified features (Google Play description).**

- "See every technique from any angle, even from under the mat".
- "A few questions after each lesson, so it actually sticks"; "Answer quick questions that make you decide, not just watch".
- "Build a streak with short daily sessions that fit around training".
- "Follow a clear beginner path: positions, guard, escapes, sweeps, submissions".
- "Six in-app coaches each cover a specialism".
- Positioning: "Two classes a week leave five days where nothing reinforces what you learned."

**Inferred.** Inferred: no journal, analytics or user game plans (none mentioned). Inferred: the daily limit is the main upgrade lever. Inferred: the "under the mat" camera means the floor can be made transparent or the camera can go below it, which solves occlusion for bottom-player grips.

**Retention mechanics.** Daily lesson cap, streak, post-lesson quiz.

**Complaints.** No public reviews shown.

**What makes it valuable.** It frames 3D as a daily micro-learning habit for the days between classes, with active recall built in, and gives all content away free.

---

### 2.5 Marune: BJJ & Martial Arts Log

**What it is.** A long-running multi-discipline training log with belt progression, competitions, weight and gi tracking, and a social feed.

**Platforms.** iPhone and iPad (iOS 17+), Apple Vision and Mac listed; Android (100+ downloads on Google Play, updated Nov 4, 2026). Version 2026.9 on iOS, Dec 3.

**Pricing (verified 27 Dec 2026).** Free with ads. Peak Monthly $8.99; Peak One Year $49.99; Ad-Free for 1 Year $3.99. App Store. Rating 4.6 from 96 ratings.

**Verified features.**

- Description headings: Training Log, Calendar View, Exercise Tracking, Belt Progression, Competition Tracker, Training Wiki, Social Features, Statistics and Insights, Peak Subscription. App Store (summarised fetch).
- "Keep track of techniques you trained", "Check in at every school where you train", "Add your total trained time and roll time", notes and photos. Google Play.
- Competitions: "Log your wins, losses and rank". Weight: "Set weight goals for competitions". "Gi Keeper" for tracking gis and their usage. Google Play.
- Social: comments and "OSS" reactions, sharing to Facebook and Instagram. Google Play.
- Recent release notes mention a Round Timer that "keeps exact time when your phone is locked" and a Gym Timer synced with Apple TV. App Store.
- An "AI Diary" voice feature is mentioned in search-result snippets of the listing; not confirmed in the text read directly.

**Inferred.** Inferred: the "Training Wiki" is user-written (Kurobi's comparison page says "wiki holds only what you write"; third party). Inferred: no supplied instruction, 3D or spaced repetition.

**Technique organisation.** Selectable move lists attached to sessions.

**Journal, progress, analytics.** The strongest area: calendar, belt timeline, competitions, weight, gear.

**Retention mechanics.** Social feed and reactions, belt timeline, check-ins.

**Complaints.**

- Categorisation: "All the training sessions other than Gi BJJ gets categorized under No-gi, which makes it hard for me to see what kind of workouts I have done". App Store review, 01/27/2020.
- Paywalled extras: "There are some features locked behind a subscription". App Store review, 12/23/2023.
- App Privacy label lists precise location, contact info and usage data linked to the user. App Store.

**What makes it valuable.** It treats the training log as a life record (belts, gyms, gis, competitions, friends). A reviewer explains the switch from notes: "I always felt like I was writing an essay. This is great because it makes selecting the techniques you trained easy to track". App Store review, 08/13/2019.

---

### 2.6 BJJBuddy: BJJ Tracker & Log

**What it is.** A submission-and-tap tracker with charts, notes, social stats and video recommendations. On the App Store since 2016 (per Kurobi's comparison page; third party).

**Platforms.** iPhone and iPad (iOS 17.6+), Android (5K+ downloads, 3.6 from 119 reviews, updated Sep 10, 2026).

**Pricing (verified 27 Dec 2026).** Free; Monthly $5.99; Annual $39.99. App Store, 4.4 from 465 ratings.

**Verified features.**

- "track your rolling, submissions, sweeps and tapps all with beautiful charts"; competition results with wins and losses. Google Play.
- "video recommendations based on your training stats". Both listings.
- "Record video notes and tag and journal your techniques. Create a virtual encyclopedia of all your best moves." Google Play.
- Apple HealthKit integration; sharing stats and following friends. App Store.
- Release notes: "voice entry for training logs", "better leaderboards layouts", "New Insights View". App Store.

**Inferred.** Inferred: it recommends external videos rather than teaching (Kurobi's page: "Points you to outside videos instead of teaching"; third party).

**Complaints.**

- Reliability: "Some saving issues (doesnt warn that your information is going to get saved over or if it is even saved at all)". Google Play review, Feb 22, 2025.
- "Need to fix the all time stats bug, it is freeze the app when you click on it." Google Play review, Aug 25, 2026.
- Fixed vocabulary: "there's no option to enter a custom technique yourself instead of choosing one of the listed options". Google Play review, Apr 8, 2022.
- Health sync gap: "the integration for the calorie burn isn't there so I have to add it in manually". App Store review, 05/01/2024.

**What makes it valuable.** Outcome data. A reviewer: "It takes your info and gives you a ton of graphs that you will look at more than you think." App Store review, 11/06/2021. Tracking what you tap to, not just what you hit, is the insight users cite.

---

### 2.7 BJJ Notes - Jiu Jitsu Tracker

**What it is.** A stats-first training journal with streaks, weekly recaps, AI insights, gym leaderboards and coach sharing.

**Platforms.** iPhone, iPad, Android. English and Spanish.

**Pricing (verified 27 Dec 2026).** Free; PRO Monthly $4.99; PRO Annual $39.00; Lifetime $149.00. App Store, 4.7 from 187 ratings. Google Play: 4.7 from 877 reviews, 10K+ downloads, "$0.99 - $159.00 per item", updated Nov 26, 2026.

**Verified features.**

- Logs "rolls, drills, submissions, sweeps, takedowns, guard passes, and taps", class notes, gi/no-gi, instructor, academy. Both listings.
- "Track submissions per roll and taps per roll". Google Play.
- "Build streaks and stay accountable"; streak protection and milestone celebrations; weekly recaps. App Store.
- "Connect with teammates and coaches to compete in monthly BJJ leaderboards"; "Coaches can share Jiu Jitsu classes, techniques, and videos with your gym". Google Play.
- "Create BJJ game plans and focus plans to improve specific areas". Google Play.
- "Track injuries, training intensity, cardio, rest, and satisfaction". Google Play.
- Belt journey with promotion photos. Google Play.
- "No ads"; "Your Jiu Jitsu training data stays private". Google Play. The App Privacy label lists health, email, name and user content linked to the user.
- Official site adds "win rates by position and guard" and spotting "game leaks". https://bjjnotes.app

**Inferred.** Inferred: no supplied instruction, 3D or spaced repetition. Inferred: "game plans" are text or list focus plans, not graph-based trees.

**Complaints.**

- Perceived bait-and-switch: "out of nowhere tried to get me to pay for everything ... it advertised some other features as free when I saw it." Google Play review, Nov 4, 2026.
- Subscription fatigue: "It would be great if you had a single payment option". Google Play review, Apr 7, 2024 (a lifetime option now exists).
- Bugs in peripheral features: "the submit a photo for training sessions does not let me upload any photos". App Store review, Jul 22, 2026.

**What makes it valuable.** Low-friction logging right after class ("I like making my notes right after class while it's fresh in my mind", Google Play review, Dec 17, 2026), streak protection, and team leaderboards that pull gyms in.

---

### 2.8 BeltChecker

**What it is.** Not a training app. A free community database for verifying BJJ rank, with profiles, promotion history and peer voting, plus side features.

**Platforms.** Web, with an "Install the app" option (inferred: an installable web app; the page gives no details). Many languages.

**Pricing (verified 27 Dec 2026).** Profiles, verification, forum, statistics and training log are free; certificates and ID cards cost a small fee. https://beltchecker.com/

**Verified features (summarised fetch of the home page).**

- "The Brazilian Jiu Jitsu practitioner database", reporting 45,585 members in 123 countries.
- Verification by community votes weighted by the voter's belt and verified status.
- Training log for sessions, hours, rounds and streaks.
- A "Beltchecker Score" from 0 to 10 based on experience, training and competing.
- Forum, events, statistics, academy map, open mats, rule book, tournament brackets, academy management, paid video coaching.

**Inferred.** Inferred: the training log is a secondary feature of an identity product.

**Complaints.** None found in the sources read. A 2018-era article reposted on a retailer blog called the verification process "appropriately thorough (and, yes, a bit time-consuming)"; it was seen only as a search snippet.

**What makes it valuable.** Identity and lineage: a verified belt history is a durable asset. Relevant to ROLLFORGE only as a pattern (promotion history with dates and promoter) and as evidence that an installable web app is acceptable to this audience.

---

### 2.9 Other BJJ training apps found (shorter profiles)

**Post Black Belt: BJJ Journal** (iPhone, Apple Watch). Verified, App Store: dedicated fields for "partners, positions, techniques, and reflections"; "140+ BJJ Techniques"; AI recommendations; widgets and Apple Health; version 4.0.x (Dec 2026) says the coach "helps you review and brings a diary back just as the memory starts to fade" and adds a technique graph where you "tap a technique to see the ones it leads to". Monthly plans $2.99-$4.99, yearly $29.99-$39.99. 5.0 from 4 ratings. Inferred: a memory-decay-timed review of journal entries, the nearest journal-app equivalent to spaced repetition.

**Rollbook: BJJ and NoGi Log** (Android verified; an iOS listing appeared in search but was not opened). Verified, Google Play: "Two taps and you're done" logging with "Same as Last"; built-in "library of 196 BJJ techniques with video"; visual game plans ("if they defend, go here"); "streaks with rest-day grace (BJJ isn't a step counter)"; monthly personal challenges built from the user's own history; Gym Passport world map; Health Connect sync; "Works offline"; free tracking with CSV export; paid tier lifts limits (free: 100 techniques and 3 Systems). 100+ downloads, updated Dec 26, 2026.

**Jits AI: BJJ Coach & Tracker** (Android verified; iOS reported by a third party). Verified, Google Play: "ONE FOCUS A WEEK"; a "nine-rung ladder" that records "where it worked, who it worked against and whether you can repeat it"; AI debriefs; voice logging; a fundamentals video series; saving clips from TikTok, Instagram and YouTube organised by technique. In-app purchases "$14.99 - $174.99 per item". 100+ downloads.

**TapTheory: BJJ IQ Sparring App** (Android verified; iOS reported by a third party). Verified, Google Play: scenario quizzes where "you choose what to do next"; 4.7 from 58 reviews, 1K+ downloads, "$7.99 - $59.99 per item". A reviewer: "this is perfect for keeping my head in the game" while away from training (Oct 8, 2026).

**GrappleTree: BJJ Study Guide** (Android verified; iOS and web inferred from "sign in with Apple" and journal sync with grappletree.app). Verified, Google Play: a branching "Grapple Tree" ("choose a move, see how your partner can react, and choose again"); "Decision practice" graded right, partly right or wrong; "Road to Blue Belt" with "Twelve milestones"; free journal; positions shown "from top and bottom, with step-by-step lessons and common mistakes"; IBJJF scoring lessons, a referee challenge and a match scorer; seven languages. Candid disclaimer: "Many lessons are drafts that no instructor has checked yet." 10+ downloads.

**MatTime: BJJ Reel to Drill** (iOS). Verified, App Store (summarised fetch): turns saved Instagram, TikTok or YouTube Shorts clips into written step-by-step breakdowns, each step labelled as said, shown or inferred; pick up to three focus moves; after each class it asks whether you did not try, drilled or used each move live. Weekly $4.99, monthly $7.99, annual $34.99, lifetime $59.99. 1 rating.

**The Guide Sites app** is covered under Grapplers Guide (2.11).

**grapl** (iOS). Verified, App Store (summarised fetch): personalised curriculum of technique cards, roll and competition log with video uploads, AI coach and "AI Gap Analysis", curriculum templates including "BJJ Survival" and a "Blue Belt Starter Kit". Pro $9.99 monthly, $79.99 annual. No ratings.

**Grapla** (iOS). Verified, Product Hunt only: a "BJJ intelligence layer" with a knowledge graph of "hundreds of positions and thousands of validated transitions", a journal, and voice or text notes from which techniques are extracted. A competitor round-up reports a one-time $8.99 Pro price (third party). No reviews.

---

### 2.10 Submeta

**What it is.** A web learning platform of structured grappling courses, dominated by one instructor (Lachlan Giles), with other instructors on separate subscriptions.

**Platforms.** Web only. Verified by absence of any app link on https://submeta.io/; third-party review: "Still no app and no downloads" (bjjmore, Dec 2026).

**Pricing.**

- Verified 27 Dec 2026, https://submeta.io/: per-instructor subscriptions, "Subscribe from $19.95/mth" (Lachlan Giles), "from $12/mth" (Adele Fornarino), "from $12.99/mth" (Simple Man Martial Arts). Some courses are sold singly ("Buy $97.00" on the course index).
- Reported by a third party (bjjmore, prices checked 5 Nov 2026): $25/month or $239.40/year for the Giles channel; single courses $79-$199; 7 free courses with a free account; payments non-refundable.

**Verified features.**

- "an online learning platform that is dedicated to bringing structure to the complex sport of grappling". https://submeta.io/
- Library size shown on the home page: 196 courses and 740 videos for the main instructor. https://submeta.io/
- Navigation: Home, Game Plan, Sets, Videos, Courses. https://submeta.io/courses
- Course filters: "Experience Level", "Category", "Subject". Cards show level and format, for example "Beginner - No-Gi", and length ("2 hours 13 minutes - 31 videos"). https://submeta.io/courses
- A progress percentage and "Continue" control appear on the home page. https://submeta.io/

**Reported by third parties (not confirmed on Submeta's own pages).**

- Short quizzes in most courses, with a "Why?" explanation after wrong answers; 32 "Sets"; per-chapter and per-course progress; "Game Plan", a six-step recommender launched June 2026 and still in beta. bjjmore review.
- Course structure of roughly two dozen chunks grouped as introduction, foundations, attacks, defences, troubleshooting; completion carries across sets. hooshmand.net review, updated Apr 2024.

**Inferred.** Inferred: no journal, no personal analytics, no spaced repetition beyond in-course quizzes, no offline use.

**User journey.** Register, get a few free courses, subscribe per instructor, filter the course index or follow a Set, watch short videos in order, answer quizzes, track completion.

**Technique organisation.** Courses, grouped into Sets, filtered by level, category, subject, gi or no-gi.

**3D or video approach.** Video only.

**Retention mechanics.** Course completion percentage, monthly new courses, quizzes (third party).

**Complaints.**

- "Still no app and no downloads." bjjmore, Dec 2026.
- "Paying per instructor adds up." and "Not every course has quizzes." bjjmore.
- "For some reason, on my cellphone I have to log in _every day_." and "The video player pops out of full-screen when it goes to the next video". hooshmand.net, 2024.
- Thin gi coverage: only 14 of 194 courses gi-only. bjjmore.

**What makes it valuable.** Structure. Reviewers repeat the point: "The entire site is structured so well" (hooshmand.net) and "The most structured way to learn jiu-jitsu online" (bjjmore). Short videos, an explicit order, and checks for understanding.

---

### 2.11 Grapplers Guide (now part of The Guide Sites)

**What it is.** A large video library sold as a one-time purchase, now delivered through a multi-discipline platform with study tools.

**Platforms.** Web app, iOS, Android. Verified: https://theguidesites.com/grapplers-guide/ ("Also on iOS & Android").

**Pricing.**

- Verified 27 Dec 2026: the official page gives no price, only "Buy once. Keep forever. No recurring rentals on your training." Google Play shows in-app purchases "$0.49 - $239.99 per item".
- Reported by third parties: $297 one-time or 6 x $55 (bjjmore, checked 15 Nov 2026); "$97 for life" for study tools alone and $299 Full Access (a competitor round-up, 11 Nov 2026). The figures disagree slightly; treat as approximately $297-$299.

**Verified features.**

- "285+" courses "Across every belt level"; 32 instructors listed. https://theguidesites.com/grapplers-guide/
- "Flashcards, flowcharts, video analysis, training log." and "Learning tools, not just videos". Same page.
- App description (Google Play, The Guide Sites):
  - "Training log - track every session and what you worked on. See your progress, streaks, and patterns over time."
  - "Game plans - build your own systems with linked lessons, sticky notes, and reorderable steps."
  - "Flowcharts - map concepts, transitions, and decision trees visually."
  - "Flashcards - spaced repetition designed for skill-based learning."
  - "Learning paths - guided journeys through specific topics, positions, or styles."
  - "Video analysis - break down your own footage frame by frame, add notes, and share with your coach."
  - Coaching marketplace, community discussions, goals, challenges and achievements; "downloads for offline review".
- Google Play: 5.0 from 7 reviews, 1K+ downloads, updated Oct 14, 2026.

**Inferred.** Inferred: the study tools are new (the platform moved in 2026 and the app has few ratings), so their depth is unproven. Inferred: flashcards are card-based recall of lesson content, not motor-skill or 3D recall.

**Technique organisation.** By position and topic with core curricula; a reviewer calls it "a library you search" (bjjmore).

**Complaints (third party, bjjmore).** "Most guest courses are years old, though."; "No set order: it is a library, not a course."; "Video quality varies between old and new courses"; "Refund terms disagree with each other"; one owner has "never logged in" since buying.

**What makes it valuable.** One payment for breadth, and it is the only instructional platform found that bundles log, game plans, flowcharts and spaced-repetition flashcards with the videos.

---

### 2.12 BJJ Fanatics (app and store)

**What it is.** The largest pay-per-title instructional store, with a player app for purchased courses.

**Platforms.** Web, iOS (15+), Android.

**Pricing.** Verified 27 Dec 2026: the app is free; courses are bought individually. App Store. Reported by third parties: most titles list at $79-$197, with frequent sales (bjjmore, Nov 2026). No subscription was found.

**Ratings.** App Store 4.9 from 4.5K ratings. Google Play 4.4 from 2.95K reviews, 50K+ downloads, updated Nov 12, 2026. Trustpilot 4.6 from 126 reviews on the page fetched, with the notes that the company "hasn't invited customers recently" and "Hasn't replied to negative reviews". Conflict: a search snippet of Trustpilot's Australian page showed 2.9 from 97 reviews; that page was not opened, so the Trustpilot score should be treated as uncertain.

**Verified features.**

- "Download all your videos to your phone or tablet"; "Timed chapters"; "Bookmarks". Google Play.
- Release notes: Chromecast, "Download All" and a download queue, playback speed, resume at bookmarked timestamps, auto-advance, AirPlay; an "all-new design" in 6.0.0 (Dec 2025). App Store (summarised fetch).

**Inferred.** Inferred: no journal, curriculum, quizzes, analytics or progress model beyond resume and bookmarks.

**Complaints.**

- "This app is garbage. It consistently deletes the videos I download." Google Play review, Sep 10, 2026.
- "There's no logic to bookmarking and it works terribly." Google Play review, Apr 4, 2023.
- "Glitchy app with terrible customer service". App Store review title, Nov 11, 2026.
- No plan or order across titles; costs add up (bjjmore).
- Positive signal on a small feature: "The continue watching option on the screen right when the app opens is one of the most important features." Google Play review, Nov 11, 2026.

**What makes it valuable.** Breadth and star instructors, ownership rather than rental, and offline viewing. "The library of content is massive, and the sales are frequent." Trustpilot, Dec 20, 2026.

---

### 2.13 Jiu Jitsu X

**What it is.** A course marketplace app from a well-known competitor's company, sold through in-app course credits.

**Platforms.** iPhone and iPad (iOS 11+). A competitor page says its Google Play link no longer works (third party).

**Pricing (verified 27 Dec 2026).** Free app; course credits from $13.99 to $99.99. App Store.

**Status.** Latest version 0.1.31, released 01/07/2023. Rating 2.7 from 61 ratings. App Store. Inferred: effectively unmaintained.

**Verified features (App Store, summarised fetch).** Offline downloads, favourites, messaging with instructors, quizzes, a free "Rolls" tab of techniques, instructor tools for building and selling courses and tracking students.

**Complaints.** A 1-star review dated 11/05/2025 reports that login hangs indefinitely and a support email went unanswered; a 2022 review says the buyer was given access to a different course than the one purchased and that the app has no help option. App Store.

**What makes it valuable.** Little today. It is a caution: a marketplace without upkeep loses trust quickly.

---

### 2.14 BJJ Mental Models

**What it is.** A concept-led audio learning platform and podcast, plus a public database of jiu-jitsu concepts.

**Platforms.** Web, its own app, or any podcast app ("in our app, on the web, or in" your podcast app). https://bjjmentalmodels.com/

**Pricing (verified 27 Dec 2026).** $20/month, free trial on request. https://bjjmentalmodels.com/. Reported by a third party: coaching tiers at $50 and $90 per month with sparring video reviews (bjjmore, checked Oct 2026).

**Verified features.**

- "The world's largest library of jiu-jitsu audio courses and masterclasses": 250+ hours, 35+ courses, 32+ instructors, four premium podcasts. https://bjjmentalmodels.com/
- A database described as "the world's most complete database of Brazilian Jiu-Jitsu concepts", in four categories: Learning, Mechanical, Social and Strategic models. Each entry is a name plus a one-sentence summary linking to a page. https://bjjmentalmodels.com/database

**Inferred.** Inferred: no technique instruction, journal or analytics; it complements technique tools.

**Complaints (third party, bjjmore).** "It is conceptual rather than step-by-step technique"; "Personal video feedback is not included in the $20 plan."

**What makes it valuable.** Named, reusable principles (alignment, knee-elbow space, phases of guard passing) that organise techniques, and an audio format for dead time: "Audio courses save so much time." (bjjmore).

---

### 2.15 Digitsu and Outlier Database

**Digitsu - BJJ Library.** iOS verified; an Android package appeared in Google Play search but was not opened. Verified, App Store (summarised fetch), 27 Dec 2026: subscription streaming, Monthly $24.99, Annual $239.99; "50+ courses"; offline downloads; progress sync; browse by topic or instructor; an AI assistant that answers questions "with video demonstrations in the conversation"; 5.0 from 14 ratings. Inferred: no journal or personal analytics.

**Outlier Database.** Only partly verifiable. The home page title is "BJJ Match Analysis & Training Database". A June 2025 newsletter post says the search page was updated "to give you statistical insights". Directory listings (search snippets, not opened) describe AI search over analysed match sequences and a paid subscription. Features and pricing were **not verified**.

---

### 2.16 Interactive 3D instruction products (non-BJJ)

**Complete Anatomy (3D4Medical from Elsevier).**

- Platforms: iPad, iPhone, Android, Windows, Mac. Google Play 3.2 from 11.2K reviews, 1M+ downloads; App Store (iPad) 4.5 from 5.1K ratings.
- Pricing, verified 27 Dec 2026, https://store.3d4medical.com/: Student $39.99 first year then $74.99/year; Professional $99.99/year; "3-day risk-free trial, no payment details required".
- Verified 3D interaction (Google Play): "models you can rotate, zoom into, isolate or dissect layer by layer"; "real-time muscle motion"; cross-sections with "real-time 2D/3D alignment"; tracing nerves and vessels with a "Branches tool"; cutting through models. App Store adds AR placement and guided courses. The store page lists "unlimited interactive bookmarks ('Screens'), questions, quizzes, and groups".
- Complaints: "suddenly you can't look around anymore ... losing almost all the progress I've made, all the notes on the structure and highlights" (Google Play, Dec 5, 2026); a price rise ("student license for 80euros, last year was 40", Google Play, Nov 21, 2026).
- A feature request worth noting: "add a structure to the structure you're already viewing to see how that specific structure relates" (Google Play, Dec 16, 2026).

**Muscle & Motion: Strength.**

- Platforms: iOS, Android. Google Play 4.7 from 20.1K reviews, 1M+ downloads; App Store 4.9 from 7.8K ratings.
- Pricing, verified 27 Dec 2026, App Store: Individual Monthly $14.99, Individual Yearly $89.00, Professional Yearly $149.00.
- Verified approach (Google Play): "animated 3D views of real lifts: muscles slide, shorten and lengthen as the movement happens"; "Shows exactly which muscles and joints are involved in each exercise"; "Reveals common mistakes so you can coach better form"; "Designed for visual learners". App Store: 1,200+ exercises, colour-coded prime movers, synergists, stabilisers and antagonists; a free tier that lets users explore the model and sample exercises.
- Complaint: "since the newest update, it won't even start, it keeps crashing" (Google Play, Dec 26, 2026).

**MoveSensei: Learn Judo.** The only 3D grappling-adjacent teaching app found outside BJJ.

- Verified, App Store: "Explore 32 throws, along with hold-downs and escapes. Rotate the camera to study movements from different angles"; a Gold tier with "slow motion and biomechanics displays showing estimated force, torque, peak power, fall speed", explicitly labelled as "illustrative estimates derived from the app animations, not measurements"; a timing game ("choose when to attack a moving opponent") around kuzushi; AI tournaments; cosmetic purchases; ads on the free tier. 4.0 from 9 ratings.
- Complaints: "Got too many ads" and "the buttons you need to use are slow" (App Store, 06/16/2025).

---

### 2.17 Fitness and performance apps (retention and logging patterns)

**Strava.**

- Verified 27 Dec 2026, https://www.strava.com/subscription: Individual $79.99/year with a 30-day trial; Family $139.99/year; Student $39.99/year. Subscription unlocks "routes, segment leaderboards, advanced training analysis and more".
- Verified, Google Play (4.6, 1.24M reviews, 100M+ downloads): "If it's not on Strava, it didn't happen"; monthly challenges with "digital badges"; a feed of "real efforts from real people"; kudos; segment leaderboards; device and app sync; goals and progress insights.
- Complaint: "they took away a large majority of the features unless you pay annually" (Google Play, May 30, 2020).

**Hevy.**

- Verified 27 Dec 2026, App Store: Pro Monthly $2.99 (a second monthly entry at $3.99), Yearly $23.99, Lifetime $74.99; 4.9 from about 111K ratings. Google Play: 4.9, 306K reviews, 5M+ downloads.
- Verified, Google Play: "No ads and free"; routines and a planner; "Hundreds of exercises with free high-quality videos"; set types (warm-up, drop, failure, superset); automatic rest timers; per-exercise graphs; following friends and copying their routines; Wear OS app. App Store adds streak tracking, month and year calendars, offline logging with sync, Apple Watch logging and yearly PR badges.
- Reported by third parties: the free tier caps routines at 4, custom exercises at 7 and graph history at 3 months. Not confirmed on a Hevy page.
- Review signal: "functions perfectly well on the free tier, but the premium option is a very reasonable price too" (Google Play, Sep 17, 2026).

**Strong.**

- Verified 27 Dec 2026, App Store: PRO 1 Month $4.99, 1 Year $29.99, Forever $99.99; free tier saves unlimited workouts but limits custom routines to 3; 4.9 from 109K ratings.
- Verified: "The simplest interface of any fitness app"; auto rest timer (Live Activity support); 1RM and volume charts; plate and warm-up calculators; CSV export; full Apple Watch app.
- Complaint: "The price is way up to $100 for lifetime ... especially when you cannot import your exported workouts and routines." (Google Play, Oct 8, 2018).

**WHOOP.**

- Verified, Google Play (4.7, 34.7K reviews): daily Sleep, Strain and Recovery scores; a Sleep score "from 0 to 100%"; coaching that "recommends everything from when to go to bed to new daily behaviors"; a one-month free trial of device and app.
- Reported by third parties (official page returned 403): memberships at about $199, $239 and $359 per year in 2026.
- Complaint: "I love the analytics but the price is ridiculous for what you get." (Google Play, Dec 16, 2026).

---

## 3. Cross-product feature matrix

Legend: **Y** = verified on a public page. **P** = partial or limited (see profile). **I** = inferred or reported only by a third party. **-** = not found on any page read (inferred absent). **?** = could not be verified.

### 3.1 BJJ products

| Product | Type | Platforms | Entry price (27 Dec 2026) | Supplied technique library | Interactive 3D | Video instruction | Training journal | Belt or stripe curriculum | Spaced repetition | Game trees or flowcharts | Coach | Personal analytics | Competition tools | Works offline | Social | Usable free tier |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| FlowRoll | Journal + library | iOS, Android | Free; Pro $9.99/mo, $59.99/yr, $129 lifetime | - (user-built) | P (new, Nov 2026) | P (user links and uploads) | Y | - | - | Y (Systems, technique web) | Y (AI) | Y (full set paid) | P (competition log) | Y (offline-first) | Y | P (20 techniques) |
| Kurobi | 3D library + log | iOS, Android | $9.99/mo, $97.99/yr, 14-day trial | Y (580+) | Y | P (external videos) | Y | - | P (30-day "gone cold") | P (editorial next / if-blocked links) | - | Y (drilled vs rolled) | P (competition entries) | Y (library and logs) | - | - (one technique) |
| RookFlow | 3D map + drill + recall | iOS, Android | Free | Y (601 positions, 1,813 moves) | Y (plus AR) | - | Y | - | Y (FSRS) | Y (game plans) | - | P (map heat, levels) | P (points in sim, timers) | Y | P (optional community) | Y |
| Beyond the Mat | 3D beginner course | Android (iOS not checked) | Free with ads; IAP $3.49-$25.99 | Y (beginner path) | Y | - | - | P (beginner path) | P (post-lesson quiz, streak) | - | P (six in-app coaches; nature not described) | - | - | ? | - | Y (daily limit) |
| Marune | Multi-art log | iOS, Android | Free with ads; $8.99/mo, $49.99/yr | - (user wiki) | - | - | Y | P (belt progression tracker) | - | - | P (AI diary, unconfirmed) | Y | Y (results, weight goals) | ? | Y | Y |
| BJJBuddy | Stats tracker | iOS, Android | Free; $5.99/mo, $39.99/yr | P (fixed move lists) | - | P (recommended videos) | Y | - | - | - | P (insights) | Y | P (match results) | ? | Y | Y |
| BJJ Notes | Stats journal | iOS, Android | Free; $4.99/mo, $39/yr, $149 lifetime | P (shared library for logging) | - | P (coach-shared) | Y | P (belt journey record) | - | P (focus and game plans) | Y (AI insights) | Y | P | ? | Y (gym leaderboards) | Y |
| BeltChecker | Rank database | Web (installable) | Free | - | - | P (links) | P | P (promotion history) | - | - | P (paid human video coaching) | P (score) | P (brackets, rule book) | ? | Y | Y |
| Post Black Belt | Journal | iOS, watchOS | Free; from $2.99/mo | P (140+ tags) | - | - | Y | P (belt and promotion countdown) | I (decay-timed review) | P (technique graph) | Y (AI) | Y | - | ? | - | Y |
| Rollbook | Log + systems | Android (iOS unverified) | Free; paid tier lifts limits | Y (196 with video) | - | P | Y | P (belt timeline) | P (revisit challenges) | Y (Systems) | - | Y | P | Y | - | Y |
| Jits AI | Focus coach | Android (iOS unverified) | IAP $14.99-$174.99 | P (fundamentals series) | - | Y | Y | - | - | - | Y (AI, video review) | Y | P | ? | P | P |
| TapTheory | Decision quizzes | Android (iOS unverified) | Free; IAP $7.99-$59.99 | - | - | - | - | - | - | P (scenario choices) | - | P | - | ? | - | Y |
| GrappleTree | Study guide | Android (iOS, web inferred) | Free; Pro IAP $3.99-$39.99 | Y (drafts) | - | - | Y | Y (12 milestones per belt path) | - | Y (branching tree) | - | - | Y (scoring lessons, match scorer) | ? | - | Y |
| MatTime | Reel to drill | iOS | Free; $7.99/mo, $34.99/yr | - (user-saved clips) | - | P (saved reels) | Y | - | P (untouched-move reminders) | - | Y (AI breakdowns) | P | - | ? | - | P |
| Submeta | Courses | Web | From $19.95/mo per instructor | Y (196 courses) | - | Y | - | P (levels, Sets) | I (in-course quizzes) | I (Game Plan beta) | - | P (completion %) | - | - | P (discussion) | P (7 free courses, third party) |
| Grapplers Guide / Guide Sites | Library + tools | Web, iOS, Android | About $297 one-time (third party) | Y (285+ courses) | - | Y | Y | P (learning paths) | Y (flashcards) | Y (flowcharts, game plans) | P (human marketplace) | P | - | P (downloads) | Y | - |
| BJJ Fanatics | Store + player | Web, iOS, Android | Free app; per-title purchases | Y (thousands of titles) | - | Y | - | - | - | - | - | - | - | Y (downloads) | - | P (free titles) |
| Jiu Jitsu X | Marketplace | iOS | Free app; credits $13.99-$99.99 | Y | - | Y | - | - | P (quizzes) | - | - | - | - | Y (downloads) | P | P |
| BJJ Mental Models | Audio concepts | Web, app, podcast | $20/mo | P (concept database) | - | - (audio) | - | - | - | - | P (paid human review) | - | - | ? | Y (community) | Y (podcast, database) |
| Digitsu | Streaming | iOS (Android, web unverified) | $24.99/mo | Y (50+ courses) | - | Y | - | - | - | - | Y (AI assistant) | P (progress sync) | - | Y (downloads) | - | - |

### 3.2 Reference products

| Product | Category | Entry price (27 Dec 2026) | 3D interaction | Logging | Retention mechanics | Free tier |
|---|---|---|---|---|---|---|
| Complete Anatomy | 3D anatomy | $39.99 first year (student), $99.99/yr (pro) | Rotate, zoom, isolate, layer dissection, cross-sections, muscle motion, AR | Bookmarked "Screens", notes | Courses, quizzes, groups | 3-day trial, no card |
| Muscle & Motion: Strength | 3D exercise anatomy | $14.99/mo, $89/yr | Rotate and zoom animated model; colour-coded muscle roles; common mistakes | Workout builder (pro tiers) | Weekly new content | Model and sample exercises |
| MoveSensei | 3D judo | Free with ads; $0.99-$3.99/mo tiers | Rotatable throws, slow motion, estimated biomechanics, timing game | - | AI tournaments, daily challenges, cosmetics | 2 tournaments a day |
| Strava | Social fitness | $79.99/yr | - | Automatic via devices | Feed, kudos, challenges, badges, segments | Yes (reduced over time) |
| Hevy | Lifting log | $2.99/mo, $23.99/yr, $74.99 lifetime | - | Routine-based, rest timers, watch | Streaks, calendars, PR badges, friends | Yes (generous) |
| Strong | Lifting log | $4.99/mo, $29.99/yr, $99.99 forever | - | Routine-based, rest timers, watch | PRs, charts | Yes (3 routines) |
| WHOOP | Wearable coaching | About $199-$359/yr (third party) | - | Passive, plus journal | Daily scores, coaching, sleep planner | 1-month trial |

---

## 4. Gaps and opportunities

### 4.1 Where existing products fall short

1. **Nobody closes the whole learning loop.** Learn it (3D or video), drill it, log it, be asked to recall it at the right time, then see the effect in analytics. Kurobi has library, log and a recency flag but no scheduler or curriculum. RookFlow has 3D, FSRS and game plans but, as far as its listing shows, no written coaching detail, no curriculum and almost no users. The Guide Sites has log, flowcharts and flashcards but only video. Journals (FlowRoll, BJJ Notes, Marune, BJJBuddy) have no supplied instruction. Inferred from the matrix.
2. **Free tiers frustrate users.** Verified complaints: 20-technique cap (FlowRoll), a lock after one technique (Kurobi), paywall prompts before the tutorial ends (FlowRoll), features that "advertised ... as free" then asked for payment (BJJ Notes).
3. **Accounts and tracking are the norm.** Kurobi requires sign-in and had a sign-in outage at launch. Marune's privacy label lists precise location. Only RookFlow states "No account needed. No ads. No tracking."
4. **3D is schematic and thin on teaching.** Kurobi calls its figures "simplified" and "schematic"; FlowRoll's are (per the brief) capsule mannequins; RookFlow offers dummy or stick styles. None of the pages read describes grip detail, pressure or weight cues, or error visualisation in 3D. Inferred: the hard part of BJJ instruction (where the weight is, which grip, what to feel) is still left to text or external video.
5. **No belt and stripe curriculum is tied to interactive content.** Belt features are records of promotions (Marune, BJJ Notes, Rollbook, Post Black Belt). GrappleTree has "Road to Blue Belt" milestones, but with text lessons it describes as unchecked drafts.
6. **Spaced repetition is rare and shallow.** Only RookFlow names a scheduler (FSRS). The Guide Sites has flashcards. Others use fixed timers (Kurobi's 30 days) or nothing.
7. **Game trees do not scale.** A FlowRoll user reports the web "gets very crowded at 100 nodes" and asks for directional arrows, custom positions and movable nodes.
8. **Coaching is cloud AI or nothing.** FlowRoll, BJJ Notes, Jits AI, Post Black Belt, grapl and Digitsu all advertise AI. No product read offers a transparent, local, rules-based coach. One reviewer explicitly values that "the AI use is fully optional".
9. **Competition tools are fragments.** Results logs (FlowRoll, Marune, BJJBuddy), weight goals (Marune), scoring lessons and a match scorer (GrappleTree). No product combines rule-set knowledge, a game plan for the event, a weight-cut timeline and a match log.
10. **Desktop and web are missing.** FlowRoll users ask for a desktop version. Submeta users complain there is no app and daily logins on mobile. Nearly every training app is native-only. Inferred: an installable PWA that works on phone and desktop is unoccupied ground; BeltChecker and The Guide Sites show a web app is acceptable to this audience.
11. **Reliability of basics.** Deleted downloads (BJJ Fanatics), unsaved entries (BJJBuddy), lost notes after a viewer freeze (Complete Anatomy), crashes after updates (Muscle & Motion). Data safety is a recurring complaint across categories.
12. **Content honesty varies.** Kurobi and GrappleTree publish clear disclaimers; most others do not say where technique content comes from or how variations by rule set are handled.

### 4.2 Concrete ways ROLLFORGE can do better (prioritised)

**P1. Ship the closed loop as the core product.**
Every technique page links four actions: watch in 3D, add to today's session, mark as drilled or hit live, and schedule recall. Analytics read from the same records. This is the gap no competitor fills end to end.

**P2. Free, local-first, no account.**
All data in the browser's local storage; full library browsing and logging without sign-in; export and import as a file. If paid tiers come later, gate depth (advanced analytics, extra curricula), never capture. Put an obvious "continue without subscribing" control on any upgrade screen and never prompt for a rating during onboarding. This answers the most frequent verified complaints directly.

**P3. Make the 3D teach what video cannot.**
Build on the conventions users already meet in Kurobi and RookFlow (free camera, flip top and bottom, scrub, single step, half speed, mirror left and right) and add:
- a floor-transparent or under-the-mat camera (Beyond the Mat's idea) for bottom-player grips;
- named checkpoints on the step-dot scrubber ("grip", "angle", "break posture", "finish") rather than anonymous dots;
- contact and weight cues: highlighted grip points, a pressure or base indicator, arrows for direction of force;
- a "common mistake" toggle that plays the wrong version beside the right one (Muscle & Motion's pattern);
- "follow one athlete" colour convention plus an isolate mode that ghosts the partner (Complete Anatomy's isolate idea).

**P4. A belt and stripe curriculum that drives the rest.**
Each stripe is a small set of positions, techniques and concepts with 3D demos, a recall check and a "shown in live rolling" check. The curriculum feeds the spaced-repetition queue and the coach. State clearly that the instructor decides promotions (GrappleTree's wording is a good model).

**P5. Real spaced repetition for motor skills.**
Use a proper scheduler (FSRS is already proven in this niche by RookFlow). Card types beyond text: "what comes next from here?" on a paused 3D frame, "they blocked it, now what?", and ordering the checkpoints of a technique. Grade by self-report after class ("did not try / drilled / hit live", the MatTime and Jits AI pattern) so that mat evidence, not just recall, moves the interval. One calm daily reminder of what is due.

**P6. Game trees that stay readable.**
Position-centred, directional graphs: positions as nodes, techniques as edges, with collapse by position, a focus view of one node and its exits, drag to arrange, and "drill this branch" which queues the 3D demos in order. Offer starter trees per belt level. This addresses the "crowded at 100 nodes" complaint.

**P7. A transparent local coach.**
Rules that read the user's own log and say why: "You have drilled five guard passes and logged none in rolling for three weeks: next session, start two rounds from open guard." Works offline, costs nothing to run, exposes no data, and can show the rule that fired. Position it against cloud AI coaches as private and explainable.

**P8. Logging in seconds.**
Two taps for a standard class, "same as last", defaults for gym and duration, optional detail after. Techniques picked from the encyclopedia or typed free-form (BJJBuddy users complain when they cannot add their own). Log taps given and taken with position, because users value seeing what they lose to.

**P9. Analytics that tell the truth.**
Drilled versus used live by goal (Kurobi's best idea), what you tap to, gi and no-gi balance, coverage of the curriculum, techniques going cold. Streaks with rest-day grace (Rollbook: "BJJ isn't a step counter") so the streak never punishes recovery or injury.

**P10. A real competition module.**
Rule-set aware scoring trainer and match scorer, an event countdown with weight tracking, a one-page game plan drawn from the user's game tree, opponent notes, and a match log that feeds analytics.

**P11. Works everywhere, including desktop.**
An installable PWA covers the desktop request made to FlowRoll and the "no app" complaint made to Submeta in one build. Offline support for the library, 3D assets and journal is essential: academy connectivity is poor (Rollbook: "academy WiFi is always terrible").

**P12. Earn trust with visible honesty.**
State sources and limits per technique, note where details differ by rule set or academy, show a safety note for dangerous techniques, and repeat that the app supports rather than replaces a coach. Publish exactly what leaves the device (RookFlow's listing is the model).

**P13. Organise by concept as well as by move.**
Tag techniques with the principle they express (alignment, frames, levers) and let users browse by concept. BJJ Mental Models shows there is demand for named principles; no technique app links them to demos.

### 4.3 Risks to plan for

- **Content cost.** Kurobi lists 580+ techniques and RookFlow 601 positions with 1,813 transitions. ROLLFORGE cannot match that at launch; a curriculum-first scope (complete coverage of the first belt) is more defensible than a thin encyclopedia. RookFlow's listing states its base data is GrappleMap, "in the public domain"; that claim and its licence should be checked independently before any reuse is considered. Nothing was downloaded for this research.
- **PWA limits.** Inferred: no HealthKit or Health Connect sync, weaker store discoverability, and install friction on iOS. Several competitors market health and watch integration.
- **3D performance on phones.** Complaints about viewer freezes (Complete Anatomy) and slow controls (MoveSensei) show that an unreliable viewer damages the whole product.
- **A crowded, fast-moving field.** Several products here shipped major changes within weeks of the research date (FlowRoll's 3D guides, Kurobi 3.0, Post Black Belt 4.0, RookFlow updates). Recheck before committing to positioning.

---

## 5. Patterns worth adopting

### 5.1 From 3D instruction products

| Pattern | Seen in | How it applies to ROLLFORGE |
|---|---|---|
| Free camera plus one-tap canonical views | Complete Anatomy, Kurobi, MoveSensei | Free orbit, with presets: top player's view, bottom player's view, side, overhead, under the mat. Always provide a "reset view" control, since a stuck camera is a top complaint. |
| Isolate, hide and layer | Complete Anatomy ("isolate or dissect layer by layer") | Ghost one athlete, show only arms or only hips, peel away to see a hidden grip. |
| Show relationships, not parts | Complete Anatomy review request ("how that specific structure relates") | Highlight the pair of contact points that matter at each checkpoint: the grip and the thing it controls. |
| Colour-coded roles | Muscle & Motion (prime movers, stabilisers, antagonists) | Colour by function at each step: controlling limb, posting limb, the limb under attack. |
| Wrong versus right | Muscle & Motion ("Reveals common mistakes") | A mistake toggle per technique, tied to the written "common mistakes" list. |
| Scrub, step, slow, mirror | Kurobi, RookFlow ("Half speed, mirrored, step by step") | Baseline viewer controls. Add loop-a-segment for the hardest transition. |
| Saved views | Complete Anatomy ("Screens") | Let users save a camera angle and frame with a note, and attach it to a journal entry or flashcard. |
| Honest labelling of estimates | MoveSensei ("illustrative estimates ... not measurements"), Kurobi ("schematic") | Label 3D as a schematic teaching aid; never imply biomechanical precision. |
| Quiz inside the viewer | Beyond the Mat, Complete Anatomy | Pause on a frame and ask what comes next; grade and feed the scheduler. |
| AR as a later extra | RookFlow, Complete Anatomy | Low priority for a PWA; note as future work only. |
| Try before paying, without a card | Complete Anatomy (3-day trial, no payment details), Muscle & Motion (free model and samples) | Let people use the real viewer on real techniques before any account or payment. |

### 5.2 From fitness and performance apps

| Pattern | Seen in | How it applies to ROLLFORGE |
|---|---|---|
| A generous free core, cheap upgrade, lifetime option | Hevy (free logging; $23.99/yr; $74.99 lifetime), BJJ Notes (lifetime after user request) | Keep logging free forever. If monetised, offer a one-time price; several reviewers ask for it. |
| Templates and "repeat last" | Hevy and Strong routines; Rollbook "Same as Last" | Session templates per class type; one tap to repeat. |
| Timers that survive the lock screen | Strong, Marune | Round timer that keeps accurate time in the background and writes the duration into the log. |
| Immediate post-session summary | Hevy (stats and graphs "at the end of the workout") | A short recap after logging: what was new, what is now due, what moved in the curriculum. |
| Weekly recap | FlowRoll weekly reports, BJJ Notes weekly recaps | One weekly digest generated locally by the rules-based coach. |
| Personal records and badges tied to real effort | Hevy PR badges, Strava badges | First time hitting a technique live, first full stripe, ten sessions in a month. Avoid vanity points. |
| Streaks with grace | Rollbook rest-day grace, BJJ Notes streak protection | Weekly-target streaks rather than daily, with planned rest and injury pause. |
| A single daily readiness-style signal | WHOOP Recovery, Sleep and Strain scores | One simple "today" card: what is due for review and one suggested focus. Avoid a wall of numbers. |
| Challenges built from the user's own history | Rollbook monthly goals, Strava challenges | Monthly personal goals ("revisit three techniques gone cold") computed locally; no social layer required. |
| Calendar and long-view history | Hevy calendars, Marune calendar and belt timeline | Month and year heat maps; a belt and stripe timeline with dates. |
| Continue where you left off | BJJ Fanatics ("continue watching ... one of the most important features"), Submeta | Home screen opens on the next lesson, the due reviews and the unfinished journal entry. |
| Export and ownership | Strong CSV export, Rollbook backup file, FlowRoll export | File export and import from day one. A reviewer's complaint that exported data could not be re-imported (Strong, 2018) is the failure to avoid. |
| Do not move free features behind a paywall later | Strava complaint (2020), BJJ Notes complaint (2026) | Decide the free boundary before launch and keep it. |
| Explain the insight, not just the number | BJJBuddy ("what your tapping most to"), WHOOP coaching | Every chart ends in one plain sentence and one suggested action from the local coach. |

---

*Compiled 27 December 2026 from public pages only. Store ratings, prices and versions change frequently; recheck before relying on any figure.*

## 6. Addendum, 1 January 2027 (gaps only)

Read on public pages on 1 January 2027; no app installed or run. Decisions: `docs/release/review-research.md`.

- **Jiu-Jitsu Logs** (iOS), https://apps.apple.com/us/app/id6740939279: tabs Today, Journal, Partners, Progress; no
  account. Version 2.0.0 (10/05/2026): "Log in one sentence", "Log Again" (repeat type, time, gym, partners), Today shows
  the week and "your next focus". 1.7.0 added a per-log training focus and "whether it clicked". 5.0 from 6 ratings.
- **RollJournal** (iOS), https://apps.apple.com/us/app/rolljournal/id6751984288: persona-based setup, sample data before
  the first log, a "Class Prep" view, achievements, optional AI coach; "under 60 seconds" per log (listing claim).
- **Jits AI**, https://apps.apple.com/us/app/jits-ai-bjj-coach-tracker/id6749017903: voice-first logging, XP and ranks.
  Written reviews report recording failures and a month of being unable to log while the AI stayed "Analyzing"; another
  objects that nothing works without the trial and subscription.
- **Hevy**, https://www.hevyapp.com/features/track-exercises/: last values in a PREVIOUS column; tap one to copy it in.
- **Strava**: reported to be replacing the per-activity Athlete Intelligence summary with ask-when-you-want chat, wider
  rollout January 2027 (https://www.t3.com/us/active/strava-athlete-intelligence-replacement-conversational-ai-1226,
  https://the5krunner.com/2026/12/17/ask-strava-ai-chat/; press reports).
- **Kurobi technique index**, https://www.kurobiapp.com/techniques: grouped by goal (submit, escape, sweep, pass, take
  down, take the back, control, defend).

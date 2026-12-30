# PaperTrail — 3–5 minute video walkthrough

**Target length:** 4:15–4:40. The narration below is about 580 words (roughly 4 minutes at a relaxed speaking pace), leaving room for clicks and command output. Do not go past 5:00.

**What the video must show:** the running app (ops desk, customer page, Part 2) and the piece of code you are proudest of.

---

## Before you record

1. **Reset the sample data** from the project root. On Windows PowerShell use `npm.cmd` (or run these in Git Bash with plain `npm`):
   ```powershell
   npm.cmd run db:reset
   ```
   Check that it finishes with `Today is 2027-01-11`. Do not edit `APP_TODAY`.
2. **Start the app:** `npm.cmd run dev`, then open <http://localhost:3000/orders>.
3. **Start with an empty "Working as".** Use a fresh private/incognito window, or open DevTools → Console and run `localStorage.removeItem("papertrail.actor")`, then reload. This lets you show the "name required" message before typing your name.
4. **Open these ahead of time:**
   - Browser tab: `/orders`
   - Browser tab: `/track`
   - Editor: `src/lib/orders.ts` at `applyTransition` (around line 158), `src/lib/calendar.ts`, and `tests/api.test.ts` at the test `stops a double click from advancing an order twice` (around line 465).
   - Terminal in the project root, ideally **Git Bash** on Windows, so the `curl` commands below paste cleanly. (PowerShell's `curl` is an alias and mangles the JSON quotes.)
5. **After recording:** run `npm.cmd run db:reset` again to restore the clean sample data, and stop the dev server.

The script assumes a fresh reset. If you fluff a step, just reload `/orders`; if the data looks wrong, reset and start the take again.

---

## 0:00–0:15 — Intro and fixed "today"

**On screen:** `/orders` with the header visible. Point briefly at **TODAY (FIXED) Mon 11 Jan 2027** and the counts (Late 4, At risk 4, On track 3, Delivered 1).

**Say:**
> Hi — this is PaperTrail, a small order-tracking app for a document-services desk. I'll show the ops order desk, the customer status page, my Part 2 "Today's list", and the code I'm most pleased with. Today is pinned to Monday 11 January 2027 in one place, `APP_TODAY` in `.env`, so every page, API call and test agrees on the date.

## 0:15–1:10 — Ops desk: filters and guarded actions

**On screen / do:**
1. Click the **Late 4** chip. Point at the URL (`?status=LATE`) and the four rows: PT-1009, PT-1001, PT-1010, PT-1012. Click **All 12**.
2. Leave **Working as** empty and click **Move to Issued** on **PT-1001**. The inline message appears: *Enter your name under "Working as" (top right) before making changes.*
3. Type `Riya Sharma` in **Working as**, then click **Move to Issued** on PT-1001 again. The row becomes **Issued** with the notice "PT-1001 moved to Issued."
4. On **PT-1002** click **Put on hold…**, then **Confirm hold** with the reason blank. The server's message appears: *A reason is required to put an order on hold.*
5. Type `Passport scan unreadable` and click **Confirm hold**. The row shows **On hold**, and the On hold count goes from 2 to 3.
6. Click **Take off hold** on PT-1002. Wait a moment: the row returns to **Documents checked** and the count goes back to 2.

**Say:**
> This is the order desk, sorted most urgent first. Status chips and stage pills are filters, kept in the URL so a view can be shared. Each row only offers legal moves. With no name entered, the browser stops me before sending a request. Once I'm "Riya Sharma", PT-1001 moves forward one step and the row updates. Next I try to hold PT-1002 with no reason: the server rejects it — that message came from the API, not just the browser. With a real reason the hold succeeds, and "Take off hold" returns the order to Documents checked, exactly where it left off.

## 1:10–1:40 — Order detail and history

**On screen / do:**
1. Open **PT-1009** (`/orders/PT-1009`). Point at the **Late** and **On hold** badges, the due date **Wed 6 Jan 2027 — 3 working days late**, and the **Hold reason** card: *No reason recorded at import*, with its explanation.
2. Scroll to **History**: the single entry, *Imported from orders.json*, dated Wed 23 Dec 2026, by System (import), with the note about the missing hold reason.
3. Open **PT-1001** (`/orders/PT-1001`, or click Orders → PT-1001) and point at its two history entries — the import, and *Moved to Issued, From Submitted, Mon 11 Jan 2027 · by Riya Sharma*.

**Say:**
> Every order has a detail page with its dates and full history: what changed, when, and who typed their name. PT-1009 arrived in the sample data already on hold with no reason. I kept it on hold, stored a clear placeholder so it's never silently blank, and explained it on the page. PT-1001 now shows my move alongside the original import.

## 1:40–2:10 — Server-side rules from the terminal

**On screen / do:** Switch to the terminal (project root) and run these two commands:

```bash
curl -i -s -X POST http://localhost:3000/api/orders/PT-1005/transitions \
  -H "content-type: application/json" -d '{"action":"advance","actor":"Riya"}'
```

```bash
curl -i -s -X POST http://localhost:3000/api/orders/PT-1006/transitions \
  -H "content-type: application/json" -d '{"action":"hold","actor":"Riya"}'
```

Point at `HTTP/1.1 409 Conflict` / `ALREADY_DELIVERED` in the first response and `HTTP/1.1 400 Bad Request` / `REASON_REQUIRED` in the second.

**Say:**
> The rules aren't just hidden buttons. Calling the API directly can't move delivered PT-1005, or hold PT-1006 without a reason. Both are rejected with a clear error code and change nothing.

## 2:10–2:40 — Customer status page

**On screen / do:** Switch to the `/track` tab.
1. Enter `PT-1001` and `asha.menon@example.com`, click **Show my order status**. Point at the plain-language card: *Hello Asha — Your application has been submitted*, the five-step timeline, **Target date Thu 7 Jan 2027**, and the apology for the delay.
2. Click **Check another order**. Enter `PT-1001` with `wrong@example.com`. Show the generic error: *We couldn't find an order with those details.*
3. Try `PT-1009` with `owen.clarke@example.com`. Show *Your order is on hold*, paused at Documents checked, with the generic line *Our team will contact you if we need anything from you.* Point out that the internal placeholder reason is **not** shown.

**Say:**
> The customer page needs the reference and email together. A wrong email gets the same generic answer as a wrong reference, so it never reveals whether an order exists. PT-1009's page says the order is paused, without leaking the internal hold reason, staff names or the needed-by date. The API returns an explicit allow-list of customer-safe fields, never a raw order.

## 2:40–3:15 — Part 2: Today's list

**On screen / do:**
1. Go to `/shortlist` (open <http://localhost:3000/shortlist>). Point at the summary: *You have time for 10 of your 11 open orders today* and *9 can move today · 2 on hold · 1 delivered*.
2. Read the first few picks: **1 PT-1001** (2 working days late), **2 PT-1012**, **3 PT-1010**. Point at **PT-1007**'s reason mentioning *The customer needs it Tue 12 Jan, earlier than the service target* and *Possible duplicate of PT-1008*.
3. Scroll to the bottom of the picks: **PT-1009** is ranked last among the picks because it is on hold, and **PT-1004** is the one left outside the list.
4. Change the capacity box to `5` and click **Update list**. Show the top five and **Outside the list (6)**.

**Say:**
> For Part 2 I ranked every open order by a planning deadline — the earlier of the service target and a usable needed-by date — then oldest in current stage, then reference. Held orders go after all workable ones because they can't move until they're released. Each pick explains its reason and next step. One bad pick: PT-1001 ranks first, but it's already with the issuing authority, so chasing it may not help. I'd ask the ops lead what "working on" an order really means, and how long each step takes.

## 3:15–4:15 — Proudest code: one pure rule engine

**On screen / do:**
1. Switch to the editor, `src/lib/orders.ts` around line 146 (`applyTransition`). Slowly point at the signature and the checks in order: actor name, `expectedStage`, `advance`, `hold`, `release`. Highlight that it returns a new order plus a history event, or a typed failure — no database calls and no `new Date()`.
2. Briefly switch to `src/lib/calendar.ts` and point at `addWorkingDays` / the `HOLIDAYS` parameter (empty set, so holidays can be added later without touching callers).
3. Switch to `tests/api.test.ts` around line 465 (`stops a double click from advancing an order twice`). Point at the two `Promise.all` calls with the same `expectedStage` and the expectations `[200, 409]`, `STALE_ORDER`, and exactly one `ADVANCED` event.
4. (Optional, time permitting) Switch to the terminal and run `npm.cmd test` (or `npm test` outside PowerShell) to show **7 files, 101 tests passed**.

**Say:**
> My proudest piece is `applyTransition` in `orders.ts`: one pure function that takes an order, raw input and today's date, and returns either a rejection with a code and message, or a new order plus the history event to write. No database, no clock, so the API, UI and tests share one rule set and can't drift apart. Dates are ISO calendar dates in UTC, so time zones can't shift a due date; the working-day maths lives in `calendar.ts`. My favourite detail is `expectedStage`: the screen sends the stage it was showing, so if someone else — or a double click — gets there first, the second call gets 409 `STALE_ORDER` instead of moving the order twice. This test fires two identical requests together and asserts one 200, one 409 and one history event. In the browser, that 409 also refreshes the row and keeps the explanation visible.

## 4:15–4:30 — Wrap-up

**On screen:** back on `/orders` or the README open in the editor.

**Say:**
> That's PaperTrail: a rules-enforced ops desk, a private customer status page, and a Part 2 shortlist that explains every pick. The README covers setup, the decisions I made, and how I used AI. Thanks for watching.

---

## If you need to cut for time (aim for 3:30–4:00)

- In 0:15–1:10, skip the empty-name step and type `Riya Sharma` first; keep the empty-reason hold rejection (it shows server enforcement in the UI).
- In 1:40–2:10, show only the first `curl` (delivered order → 409).
- In 3:15–4:15, skip running `npm test` and just show the double-click test code.

## Common recording snags

- **`npm.ps1` blocked / "running scripts is disabled":** use `npm.cmd` and `npx.cmd` in PowerShell, or run Git Bash.
- **PT-1001 doesn't show "Move to Issued":** the data was already changed. Run `npm.cmd run db:reset` and reload.
- **No "Enter your name…" error when you click Move:** a name is still saved in `localStorage`. Run `localStorage.removeItem("papertrail.actor")` in DevTools and reload, or use a private window.
- **`curl` returns `INVALID_JSON`:** you are in PowerShell, which strips the JSON quotes. Use Git Bash, or test the API from the browser instead.
- **"Working as" is empty after reload / hydration flicker:** the name loads from `localStorage` on the client; it settles immediately after load. Type your name once and it persists across tabs.

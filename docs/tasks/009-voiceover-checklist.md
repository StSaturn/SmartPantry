# Task 009: manual VoiceOver checklist (Review pantry page)

Acceptance criterion AC18 (screen reader). A manual pass by a person using VoiceOver. An axe run or an
accessibility-tree inspection is NOT a screen-reader pass and is not counted. Following the Task 008 lesson (R5),
a step counts only if the hosted database shows it: the harness verifies the observer's actions against the database
BEFORE it deletes anything, and any step the database does not show is NOT certified.

Setup (prepared by the Release Manager seat): a headed Chrome window, opened by the harness, is on the Review pantry
page of a temporary run-labelled household in the hosted development project, served from a local production build on
`http://localhost:3101`. Work only in THAT window. Data (names carry the run label): Salt "about 100 g"; Oats "about 300 g";
Flour (about half full, package size 1 kg, an estimate); Rice (exact 700 g, package size 1 kg); Beans ("half a bag", no package size);
Milk (500 ml). Do not use any real account.

How: turn VoiceOver on (Cmd+F5), click once inside the Chrome window, use VoiceOver navigation (VO = Control+Option): VO+Right/Left
to read, VO+Cmd+H next heading, VO+Cmd+J next control, Tab/Space/Enter for controls. For each step write what VoiceOver SAID
(roughly) and Pass or Fail. Do each action exactly once, do not reload, and do not use another window.

| #   | Do                                                                   | Expected to be heard                                                                                                                                                                     | Heard | Pass/Fail |
| --- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | --------- |
| 1   | Listen to the page after VoiceOver is on (VO+A to read from the top) | Heading "Review pantry" (level 1); the Main navigation landmark; the sentence "Nothing changes until you press a button for an item"; a location heading "Pantry" announced as a heading |       |           |
| 2   | Move into the list                                                   | "list" with a count of rows (6); each row a list item named after the item                                                                                                               |       |           |
| 3   | Read the Salt row                                                    | Name, "in Pantry", the amount "about 100 g", "Last changed ..."                                                                                                                          |       |           |
| 4   | Read the Flour row                                                   | "Estimated from About half full" and "Package size: 1 kg" are spoken                                                                                                                     |       |           |
| 5   | Read the Beans row                                                   | "About half full. Add a package size to estimate an amount." is spoken                                                                                                                   |       |           |
| 6   | Move across the buttons of the Salt row                              | Names include the item: "Confirm ... Salt", "Adjust ... Salt", "Mark empty ... Salt", "Skip ... Salt"; Adjust is announced as collapsed/expandable; Skip as a toggle button              |       |           |
| 7   | Press Skip on Beans                                                  | The row says "Skipped for now"; the button now reads "Undo skip" (this writes nothing)                                                                                                   |       |           |
| 8   | Press Adjust on Rice                                                 | The form opens; fields are announced with labels "New amount for ... Rice" (edit text) and "Or how full it is" (pop-up button)                                                           |       |           |
| 9   | In Rice, choose "About half full" under "Or how full it is"          | A checkbox appears and is announced: "Replace the exact amount with an estimate from this fullness"                                                                                      |       |           |
| 10  | Press "Save ... Rice" WITHOUT ticking                                | An error is announced at once (an alert) such as "Choosing a fullness replaces the exact amount with an estimate. Confirm the replacement to continue." Nothing is saved                 |       |           |
| 11  | Tick the checkbox, press "Save ... Rice" again                       | A status is announced politely, "... is now about 0.5 kg" (or similar)                                                                                                                   |       |           |
| 12  | Press Confirm on Salt                                                | A status is announced, "... confirmed: 100 g."; record where VoiceOver focus lands afterwards (it should return to the Salt row)                                                         |       |           |
| 13  | Press Mark empty on Oats                                             | A status is announced, "... marked empty."                                                                                                                                               |       |           |
| 14  | Press Mark empty on Milk                                             | An alert is announced at once: "This item changed since you loaded it, so nothing was saved. Refresh the list and look again." (the harness changed Milk after the page loaded)          |       |           |

Also note anything confusing, unlabelled, or read twice, and the macOS, Chrome, and VoiceOver versions. Blockers are any Fail on 1, 2, 4, 5, 6, 10, 11, 12 or 14.

Database expectations the harness checks before cleanup (the observer waits until this passes):
Beans untouched (Skip wrote nothing); Rice exactly one new `correct` event (the refused Save wrote nothing) from exact 700 g to the 500 g estimate;
Salt exactly one new `correct` event from "about 100 g" to confirmed 100 g; Oats exactly one new `correct` event to a confirmed empty (0 or empty band);
Milk exactly one event, from the harness edit, and none from the observer; Flour no event; no cooking record; every touched item's event trail folds to its stored row.

Result: NOT RUN. The founder explicitly accepted the risk of not running the Task 009 manual VoiceOver pass on 2026-10-14 (R6): founder-accepted missing manual accessibility evidence, NOT a pass. The prepared session was closed and its data deleted; no further VoiceOver session is to be requested.

# Task 008 H4: manual VoiceOver checklist (cooking review and confirmation)

Smallest exact pass for acceptance criterion AC18 (screen reader). It is a manual check by a
person using VoiceOver. An axe run or an accessibility-tree inspection is NOT a screen-reader
pass and is not counted here.

Setup (prepared by the Release Manager seat): a headed Chrome window is open on the cooking
review page of a temporary, run-labelled household in the hosted development project. The page
is served from a local production build on `http://localhost:3101`. Data: rice, milk and eggs
(deductible), flour 60 g against a recipe line of 100 g (short), butter "about 200 g"
(approximate, cannot be deducted), salt "to taste" (no amount). All data and the temporary user
are deleted when the session is closed. Do not use any real account.

How: turn VoiceOver on (Cmd+F5), click once inside the Chrome window, use only VoiceOver
navigation (VO = Control+Option): VO+Right/Left to read, VO+Cmd+H for next heading, VO+Cmd+J
for next control, Tab/Space/Enter for controls. For each step write what VoiceOver SAID (words,
roughly), then Pass or Fail.

| #   | Do                                                 | Expected to be heard                                                                                                                 | Heard | Pass/Fail |
| --- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----- | --------- |
| 1   | Reload the page (Cmd+R) and listen                 | "Checking your pantry" status, then the page heading "I cooked this: ... VoiceOver bowl" and a summary such as "For 4 servings: ..." |       |           |
| 2   | VO+Cmd+H repeatedly                                | Headings: "What to deduct", "Cannot be deducted", "Nothing to deduct"                                                                |       |           |
| 3   | Move into the deduct section                       | A list is recognized ("list, N items")                                                                                               |       |           |
| 4   | Go to the first checkbox                           | "Deduct ... for rice, checkbox, checked" (the item name and the recipe line are both spoken)                                         |       |           |
| 5   | Go to its amount field                             | "Amount to deduct, edit text" with the value (for example "1.1 lb" or similar)                                                       |       |           |
| 6   | Find the flour row                                 | The words "Less in the pantry than needed" are spoken (status is conveyed by words, not colour)                                      |       |           |
| 7   | Read the "Cannot be deducted" section              | Butter listed with text saying it is not an exact amount                                                                             |       |           |
| 8   | In the rice amount field type `abc`                | An error is announced automatically ("alert"), and the confirm button is reported as dimmed/unavailable                              |       |           |
| 9   | Restore a valid amount (type `400 g`)              | The error goes away; confirm is available again                                                                                      |       |           |
| 10  | In Servings type `abc`                             | An error about whole numbers is announced; then set servings back to `4`                                                             |       |           |
| 11  | Activate "Confirm and deduct N amounts" with Enter | A status is announced ("Deducted from ... pantry items ...") and a link "See what changed and undo" appears                          |       |           |
| 12  | Follow that link                                   | Heading "Cooked: ..." and a list of items with "Before ..., now ..."                                                                 |       |           |
| 13  | Activate "Undo this cook"                          | "Undone. Your pantry is back to what it was before you cooked." is announced                                                         |       |           |

Also note anything confusing, unlabelled, or read twice, and the macOS, Chrome, and VoiceOver
versions you used. Blockers are any "Fail" on 1, 3, 4, 5, 6, 8, 11 or 13.

Result: steps 1 to 10 reported as Pass by the human observer through the Portfolio PM on 2026-10-13 (macOS 27.0.1 build 26A434, Google Chrome 155.0.8059.40, VoiceOver 10). Steps 11 to 13: NOT CERTIFIED. The observer reported them as passed in two sessions, but the hosted database showed no cooking record afterwards in either, so there is no database evidence of the cook or the undo. See the last section of `008-hosted-verification-record-rerun.md`. To close: repeat steps 11 to 13 in the harness-opened Chrome window with the database verification passing before cleanup.
Risk decision: ACCEPTED as a residual risk by the user on 2026-10-13 ("I accept the risk"): H4 steps 11 to 13 (confirm, change-and-undo link, undo) have no database-verified screen-reader evidence. This is an acceptance of the risk, not a pass: the steps remain uncertified. Compensating evidence, which is not a screen-reader pass: the automated hosted Chrome pass (8.8 to 8.15, axe zero violations) and the API tests cover the same behaviour. Steps 1 to 10 are the observer's report.

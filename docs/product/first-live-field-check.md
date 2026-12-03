# First live iPhone field check

**Owner action on the existing hosted PWA; no release required.** Use one roster duty with an inbound and outbound AMS turn. Compare with your normal operational sources when practical; the app is not a clearance or a substitute for them.

For each row, record **passed**, **mismatch**, or **not observed** privately. Initial state for every row is **not observed**. A configured key is not proof of connectivity. An absent provider field stays unobserved, not automatically a pass or defect.

| When | Observation |
| --- | --- |
| Before duty | Settings > Operational readiness: note Flight desk and AF/KLM status separately. In Import Duty, preview the current publication. Only tap Import schedule if the preview matches the intended roster and an import is needed. |
| After preview/import | Compare one complete duty to the publication on both Home and Calendar: leg count, order, stations and scheduled times. No live annotation may replace or reorder a planned leg. |
| Inside 90 minutes of outbound departure | Compare the transport chip with the **departure parking position**, not the passenger gate. A/Y, B91-B95 and D88-D95 are bus; other numbered B/C/D positions are walk. Unknown position must not imply walk. |
| Same window | Compare **TOBT** and **TSAT** separately where available. TSAT is a start-up target, not off-block time or clearance. If a target is missing, verify the roster baseline is intact and mark the unavailable comparison not observed. |
| AMS turnaround | Open the outbound flight sheet. Check that the inbound reference is **your crew's arriving leg**, not the next aircraft's previous flight, and uses on-block time, not touchdown. Note whether it is actual, estimated or scheduled; don't treat a fallback as an actual. |
| BMC and countdown | With default settings: earliest BMC arrival = on-block + 20 min; leave BMC = TOBT (or labeled scheduled fallback) minus 50 min. TSAT must not shift this deadline. Check the displayed usable time and the countdown in the popup against the same time basis. A 70-min turn leaves 0 min; 100 min leaves 30 min and qualifies. These are reference cases, not two extra turns to fly. |

Report only the row, outcome and a sanitized description (e.g. "transport used passenger gate despite known remote stand"). Keep private flight details, exact operational timestamps, screenshots, payloads and credentials out of GitHub. File a GitHub issue with fictional inputs and expected/observed behavior only for a confirmed mismatch. If no mismatch was seen, say which rows actually passed and which remain unobserved.

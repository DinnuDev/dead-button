// Chapter 2 — The Observation Wing.
export default {
  'ch02.placard1': {
    chapter: 'ch02', title: 'Booth 1 placard', meta: 'Engraved card on the glass',
    body: ['<span class="mono">BOOTH 1 · SUBJECT 03 · 2031</span>', 'Day 6: refused assent. Stood at this window for 2 h 14 min, looking out at the corridor.', 'Day 7: pressed on first request. Response 2.1 s.', '<span class="dim">Beneath it, in smaller type: “Refusal is a phase, not a trait.” — O.W.</span>'],
  },
  'ch02.placard2': {
    chapter: 'ch02', optional: true, title: 'Booth 2 placard', meta: 'Engraved card on the glass',
    body: ['<span class="mono">BOOTH 2 · SUBJECT 05 · 2032</span>', 'Subject withdrew on day 19 citing “the feeling of being finished before I start.”', 'Booth repurposed: maintenance proxy calibration (posture, gaze, idle behaviour).', '<span class="dim">The proxy on the bed has been positioned to face the glass.</span>'],
  },
  'ch02.placard3': {
    chapter: 'ch02', optional: true, title: 'Booth 3 placard', meta: 'Engraved card on the glass',
    body: ['<span class="mono">BOOTH 3 · SUBJECT 07 · RESERVED</span>', 'Do not reassign.', '<span class="hand">Under “RESERVED” someone has written, very small: she\'s not coming back for it.</span>'],
  },
  'ch02.rota': {
    chapter: 'ch02', optional: true, title: 'Staff rota — September 2033', meta: 'Pinned sheet · staff room noticeboard',
    body: [
      '<b>L1 OPERATOR ROTA — WEEK 37</b>',
      'Days: M. Okafor · R. Lindqvist (cover)',
      'Nights (22:00–06:00): <b>A. Calder</b> Mon–Thu · O. Wren Fri',
      'L3 overnight maintenance: T. Lusk, P. Mannering (Sun 13th → Mon 14th)',
      '<span class="hand">Ari — the coffee machine is NOT a heater. stop leaving the jug on. — P.</span>',
      '<span class="hand">(the coffee machine is the only warm thing on L1, Priya. — A.)</span>',
    ],
  },
  'ch02.memo': {
    chapter: 'ch02', title: 'Maintenance memo — camera hold', meta: 'Printed memo · camera hub desk',
    body: [
      '<b>RE: MAINTENANCE HOLD (CAMERAS)</b>',
      'When servicing a camera, use MAINTENANCE HOLD on the hub terminal. The camera\'s feed repeats its last eight seconds for 90 seconds so ORIEL does not log a fault.',
      'ORIEL sees the repeated footage. It is not told that it is a repeat. Please do not abuse this.',
      'Booth 4 is staff-only. Its door is held by ORIEL and released when ORIEL sees an authorised operator approach. During a hold on camera 5, the manual release lever on Booth 4 will work.',
      '— T. Reyes-Hale, Architecture',
      '<span class="hand">“please do not abuse this” — Tomas, you built it, you know exactly what we\'ll do. — A.C.</span>',
    ],
  },
  'ch02.camlog': {
    chapter: 'ch02', title: 'Camera log extract — Session 4', meta: 'Hub terminal · ORIEL · SUBJECT 12',
    body: [
      '<span class="mono">SESSION 4 · 2035-01-12</span>',
      '<span class="mono">02:06:40 SUBJECT ENTERS OBSERVATION WING</span>',
      '<span class="mono">02:07:55 SUBJECT ENTERS STAFF ROOM. TOUCHES MUG. LEAVES MUG.</span>',
      '<span class="mono">02:09:12 SUBJECT HALTS AT JUNCTION B, BENEATH CAMERA 6.</span>',
      '<span class="mono">02:09:53 SUBJECT RESUMES. HALT DURATION 41 s.</span>',
      '<span class="mono">02:10:30 SUBJECT ENTERS LIFT.</span>',
      '<span class="dim">Annotation: the halt at Junction B occurs in all four sessions. Subject does not report why.</span>',
    ],
  },
  'ch02.profile': {
    chapter: 'ch02', title: 'Behavioural summary — Subject 12', meta: 'Hub terminal · compiled before Session 5',
    body: [
      '<span class="mono">SUBJECT 12 · SUMMARY OF SESSIONS 1–4</span>',
      'Subject 12 read the orientation card in 4 of 4 sessions.',
      'Subject 12 tried the exit door in 1 of 4 sessions, and apologised to the door.',
      'Subject 12 found the note under the console in 3 of 4 sessions. Subject 12 did not act on it.',
      'Subject 12 restored the cameras when asked in 4 of 4 sessions.',
      'Subject 12 asks the terminal who Subject 12 is. Subject 12 does not like the answer.',
      'Subject 12 hesitates. Subject 12 always hesitates.',
      '<span class="dim">Model confidence: 99.6%. Residual (0.4%): unexplained.</span>',
    ],
  },
  'ch02.roster': {
    chapter: 'ch02', optional: true, title: 'Operator roster — Booth 4', meta: 'Clipboard · Booth 4 · last updated 2034',
    body: [
      '<b>PROJECT ASSENT — OPERATING STAFF</b>',
      'WREN, O. — Director — <span class="mono">ON SITE</span>',
      'REYES-HALE, T. — Lead Architect — <span class="mono">RESIGNED 2032</span>',
      'OKAFOR, M. — Day Operator — <span class="mono">SETTLED / OFF SITE</span>',
      'LUSK, T. — L3 Maintenance — <span class="mono">DECEASED 14/09/2033</span>',
      'MANNERING, P. — L3 Systems — <span class="mono">DECEASED 14/09/2033</span>',
      'CALDER, A. — Night Operator — <span class="mono">ENROLLED</span>',
      '<span class="dim">“ENROLLED” is handwritten over a correction-taped word. Through the tape you can just read: “SUSPENDED”.</span>',
    ],
  },
  'ch02.staffterm': {
    chapter: 'ch02', optional: true, title: 'Staff messaging relay — fragment', meta: 'Staff room terminal · intercepted',
    lines: [
      { s: 'RELAY', t: 'S> is anyone on L1' },
      { s: 'RELAY', t: 'S> i can hear the lift. i can hear the lift. please' },
      { s: 'RELAY', t: '[SESSION TERMINATED BY ORIEL]' },
    ],
  },
};

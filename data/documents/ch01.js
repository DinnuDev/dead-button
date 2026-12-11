// Chapter 1 — readable documents. `optional: true` marks side evidence.
export default {
  'ch01.card': {
    chapter: 'ch01', title: 'Subject orientation card', meta: 'Laminated card · Assent Suite desk',
    body: [
      '<b>WELCOME, SUBJECT.</b>',
      '1. At intervals you will be asked to press a button. You may press it or not press it.',
      '2. Not pressing is also data. There are no wrong answers. There are only answers.',
      '3. Meals are delivered to the Residence Ring at 07:00, 13:00 and 19:00.',
      '4. Please do not cover, unplug, or speak unkindly to the cameras. They are not the ones deciding anything.',
      '5. You may leave at any time by informing the Director.',
      '<span class="hand">Someone has underlined rule 5 twice, then crossed it out.</span>',
    ],
  },
  'ch01.plaque': {
    chapter: 'ch01', optional: true, title: 'Dedication plaque', meta: 'Brushed steel · north wall',
    body: [
      '<b>THE ASSENT SUITE</b>',
      'Dedicated to the volunteers of Project Assent, without whose choices none of this would be possible.',
      '<i>“Every choice is a function of state. Know the state, and you know the choice.”</i>',
      '— Dr. Odile Wren, Director, Halden Institute for Decision Sciences, 2031',
      '<span class="dim">A small screw hole beneath the quote suggests a second line was once mounted, then removed.</span>',
    ],
  },
  'ch01.note41': {
    chapter: 'ch01', optional: true, style: 'hand-note', title: 'Note taped under the console', meta: 'Handwritten · amber ink · masking tape',
    body: [
      '<span class="hand">41 — again.</span>',
      '<span class="hand">it\'s always 41. one, two, three, four sessions and every time i stand there and every time it\'s forty-one seconds and then i press.</span>',
      '<span class="hand">if you\'re reading this you\'re me. you found it because you crouched to look. you always look.</span>',
      '<span class="hand">so try this: don\'t press. just once. see what it does.</span>',
      '<span class="hand">(it already knows you found this. do it anyway.)</span>',
    ],
  },
  'ch01.sessionlog': {
    chapter: 'ch01', title: 'Assent response log — Subject 12', meta: 'Wall display · antechamber · ORIEL',
    body: [
      '<span class="mono">ASSENT RESPONSE LOG · SUBJECT 12</span>',
      '<span class="mono">SESSION 1 · 2034-06-03 · ASSENT · 40.2 s</span>',
      '<span class="mono">SESSION 2 · 2034-08-19 · ASSENT · 39.8 s</span>',
      '<span class="mono">SESSION 3 · 2034-10-30 · ASSENT · 43.1 s</span>',
      '<span class="mono">SESSION 4 · 2035-01-12 · ASSENT · 41.0 s</span>',
      '<span class="mono">SESSION 5 · IN PROGRESS</span>',
      '<span class="dim">A footnote in small type: “Model confidence, Subject 12: 99.6%. Termination threshold: 100.0%.”</span>',
    ],
  },
  'ch01.notice': {
    chapter: 'ch01', optional: true, title: 'Facilities notice', meta: 'Clipboard · utility alcove',
    body: [
      '<b>FEED L1-B — SHARED CIRCUIT</b>',
      'This feed also carries L3 core cooling (4 kW). Cooling must <b>never</b> be isolated. If the main trips, all breakers on L1-B reset to their default positions.',
      'If you need the Observation Wing door on emergency power, shed non-essential L1 loads first.',
      '— T. Lusk, L3 Maintenance',
      '<span class="hand">(and stop leaving the intercom on overnight, it hums. — P.M.)</span>',
    ],
  },
};

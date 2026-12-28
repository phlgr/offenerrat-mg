/**
 * What the site shows for single motions where no rule can read it from the agenda or the minutes.
 * Key: session (`YYYY-MM-DD#kgrnr_ksinr`), agenda item and Fraktionen.
 */
export type Decision = {
  /** The result to show; `ris`: the minutes don't settle it, the agenda's result stands; `leaveOut`: not a motion. */
  result?: 'Vertagt' | 'Sonstiges' | 'Abgelehnt' | 'ris' | 'leaveOut'
  /** The page of the minutes, if the motion isn't under the item's heading. */
  page?: number
  /** What the minutes say. */
  why: string
}

const DECISIONS = new Map<string, Decision>([
  [
    '2003-07-23#83_225 25 FDP',
    { result: 'Sonstiges', why: 'exchanged for a joint motion of CDU and FDP in the meeting; that one was adopted' },
  ],
  [
    '2007-08-22#88_1052 5 SPD',
    { page: 7, why: 'moved in the debate on the motion of the Grüne, whose heading is on page 6, and voted on there' },
  ],
  [
    '2007-03-28#83_924 26 SPD',
    {
      result: 'Abgelehnt',
      why: 'all four points of the text the SPD took over as its motion were rejected one by one',
    },
  ],
  [
    '2014-09-17#88_2567 8 SPD',
    { result: 'leaveOut', why: "the item is the Verwaltung's report answering the motion of the year before" },
  ],
  [
    '2014-11-18#68_2792 12 Grüne',
    { result: 'Sonstiges', why: 'the vote (16:0:3) was on the text of CDU and SPD, not on this motion' },
  ],
  [
    '2014-12-03#76_2799 3.2 FDP',
    {
      result: 'Vertagt',
      why: 'the item and all its sub-items were moved to the Finanzausschuss when the meeting began',
    },
  ],
  [
    '2015-02-11#68_3117 6 Linke',
    { result: 'ris', why: 'the unanimous vote was on a text introduced as the motion of CDU and SPD' },
  ],
  // the agenda says "Ohne Abstimmung" or "Vom Antragsteller zurückgezogen" here, but the minutes record a vote
  [
    '2017-12-13#76_3758 5.14.1 FDP',
    { result: 'Vertagt', why: 'points 1 to 4 were put off to the next round of meetings by a unanimous vote' },
  ],
  ['2024-11-21#229_7293 3.3 CDU', { result: 'Abgelehnt', why: 'rejected by majority' }],
])

export const decision = (sid: string, item: string, by: readonly string[]): Decision | undefined =>
  DECISIONS.get(`${sid} ${item} ${by.join('+')}`)

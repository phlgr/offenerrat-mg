/**
 * What the site shows for single motions where no rule can read it from the agenda or the minutes.
 * Key: session (`YYYY-MM-DD#kgrnr_ksinr`), agenda item and Fraktionen.
 */
export type Decision = {
  /** The result to show; `ris`: the minutes don't settle it, the agenda's result stands; `leaveOut`: not a motion. */
  result?: 'Einstimmig' | 'Mehrheitlich' | 'Abgelehnt' | 'Vertagt' | 'Sonstiges' | 'ris' | 'leaveOut'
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
    '2007-10-25#68_1058 4 CDU+FDP',
    { result: 'Einstimmig', why: 'a text following this motion was adopted unanimously, debated together with item 5' },
  ],
  [
    '2007-10-25#68_1058 5 Grüne',
    { result: 'ris', why: 'the vote was on the motion of CDU and FDP, debated together with this one' },
  ],
  [
    '2005-02-01#88_686 7 Grüne',
    { result: 'Sonstiges', why: 'the motion was not voted on; what was adopted is a request for a report' },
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
  [
    '2010-02-09#82_1534 20 CDU',
    { result: 'ris', why: 'the unanimous vote was on a check of the costs before deciding on the motion' },
  ],
  [
    '2011-04-13#83_1786 28 CDU',
    { result: 'Einstimmig', why: 'adopted unanimously with changes, after an addition of the Linke was rejected' },
  ],
  ['2011-12-01#68_1847 6 CDU', { result: 'ris', why: 'the vote was on the motion of SPD, Grüne and FDP' }],
  [
    '2012-05-10#125_2123 5.4 CDU',
    { result: 'ris', why: 'adopted 19:0; the vote after it (8:11) was on another motion of the CDU' },
  ],
  [
    '2013-06-18#82_2341 22 Grüne',
    { result: 'Abgelehnt', why: 'rejected with 2 to 16 votes; the unanimous vote was on the motion of the SPD' },
  ],
  [
    '2013-11-05#82_2343 28 FWG',
    { result: 'ris', why: 'the vote was on access to the files; the motion itself was no longer to be voted on' },
  ],
  [
    '2018-11-29#80_4111 11.3 CDU+SPD',
    { result: 'Mehrheitlich', why: 'its first point was adopted unanimously, the second with 15 to 1 votes' },
  ],
  // the agenda says "Ohne Abstimmung" or "Vom Antragsteller zurückgezogen" here, but the minutes record a vote
  [
    '2017-12-13#76_3758 5.14.1 FDP',
    { result: 'Vertagt', why: 'points 1 to 4 were put off to the next round of meetings by a unanimous vote' },
  ],
  ['2024-11-21#229_7293 3.3 CDU', { result: 'Abgelehnt', why: 'rejected by majority' }],
  [
    '2021-12-15#83_5391 15.1 Linke',
    { result: 'Vertagt', why: 'put off to the next Hauptausschuss by a unanimous vote under item 15' },
  ],
  // the agenda has no Beschluss for these or only "Siehe Niederschrift"; the minutes say what happened to the motion
  [
    '2019-07-03#83_4565 25.1 Grüne',
    {
      result: 'Vertagt',
      why: 'referred to the committee that will discuss the Wohnungsmarktbericht, by a unanimous vote under item 25',
    },
  ],
  [
    '2017-07-05#83_3743 40 Grüne',
    { result: 'Sonstiges', why: 'withdrawn, to be moved again in the next round of meetings' },
  ],
  [
    '2018-08-29#83_4513 9 Grüne+FDP+Linke',
    { result: 'Sonstiges', why: 'withdrawn after the report the motion asked for was given in the meeting' },
  ],
  ['2019-03-07#82_4680 2.3.1 Grüne', { result: 'Sonstiges', why: 'withdrawn' }],
  ['2019-03-07#82_4680 2.9.1 Grüne', { result: 'Sonstiges', why: 'withdrawn' }],
  ['2019-10-02#83_4566 34 Grüne', { result: 'Sonstiges', why: 'withdrawn after the Verwaltung announced a report' }],
  // the agenda says "Vertagt (s. Niederschrift)", the minutes say withdrawn
  ['2012-06-27#76_2014 29 CDU', { result: 'Sonstiges', why: 'withdrawn when the agenda was settled' }],
])

export const decision = (sid: string, item: string, by: readonly string[]): Decision | undefined =>
  DECISIONS.get(`${sid} ${item} ${by.join('+')}`)

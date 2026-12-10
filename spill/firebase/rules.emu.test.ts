import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { get, ref, remove, serverTimestamp, set, update } from 'firebase/database'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

/**
 * Databasereglene for spillene, testet mot Firebase-emulatoren. Kjøres med `npm run test:rules`
 * (starter emulatoren selv). Ingenting her rører den ekte databasen.
 */
let env: RulesTestEnvironment
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-minigames',
    database: { host: '127.0.0.1', port: 9000, rules: readFileSync('database.rules.json', 'utf8') },
  })
})
afterAll(() => env.cleanup())
beforeEach(() => env.clearDatabase())

const ada = () => env.authenticatedContext('ada').database()
const bo = () => env.authenticatedContext('bo').database()
const nobody = () => env.unauthenticatedContext().database()

/**
 * Rangeringshatten (spill/rangeringshatten): rommene ligger i rangeringshatten/<KODE>.
 * Mac-en som laget rommet (host) styrer spillet, hver telefon skriver bare sitt eget navn og sin egen liste.
 * Alle spillene står i samme fil, fordi testfilene ellers tømmer databasen for hverandre.
 */
const mac = () => env.authenticatedContext('mac').database()
const R = 'rom/KQQM/rangeringshatten'
const newRoom = (host = 'mac') => ({ host, created: 1, state: '{"phase":"lobby"}' })
const seed = () => env.withSecurityRulesDisabled((c) => set(ref(c.database(), R), newRoom()))

describe('rangeringshatten', () => {
  it('innloggede kan lage et rom med seg selv som vert', async () => {
    await assertSucceeds(set(ref(mac(), R), newRoom()))
    await assertFails(set(ref(nobody(), 'rom/KQQN/rangeringshatten'), newRoom()))
    await assertFails(set(ref(ada(), 'rom/KQQP/rangeringshatten'), newRoom('mac')))
    await assertFails(set(ref(ada(), 'rom/KQQR/rangeringshatten'), { host: 'ada', created: 1 }))
  })

  it('koden må ha fire bokstaver uten de som er lette å forveksle', async () => {
    await assertFails(set(ref(mac(), 'rom/KQQ2/rangeringshatten'), newRoom()))
    await assertFails(set(ref(mac(), 'rom/kqqm/rangeringshatten'), newRoom()))
    await assertFails(set(ref(mac(), 'rom/KQQMX/rangeringshatten'), newRoom()))
  })

  it('bare verten endrer spillet og kan slette rommet', async () => {
    await seed()
    await assertSucceeds(set(ref(mac(), `${R}/state`), '{"phase":"rank"}'))
    await assertFails(set(ref(ada(), `${R}/state`), '{"phase":"final"}'))
    await assertFails(set(ref(ada(), R), newRoom('ada')))
    await assertFails(remove(ref(ada(), R)))
    await assertSucceeds(remove(ref(mac(), R)))
  })

  it('en spiller skriver bare sitt eget navn og sin egen liste', async () => {
    await seed()
    await assertSucceeds(set(ref(ada(), `${R}/players/ada`), '{"name":"Ada","at":1}'))
    await assertFails(set(ref(ada(), `${R}/players/bo`), '{"name":"Bo","at":1}'))
    await assertSucceeds(set(ref(ada(), `${R}/rankings/r0/ada`), '[0,1,2,3,4,5,6,7]'))
    await assertFails(set(ref(bo(), `${R}/rankings/r0/ada`), '[7,6,5,4,3,2,1,0]'))
    await assertFails(set(ref(ada(), `${R}/rankings/x0/ada`), '[0,1,2,3,4,5,6,7]'))
    await assertSucceeds(set(ref(ada(), `${R}/rankings/r142/ada`), '[0,1,2,3,4,5,6,7]'))
    await assertFails(set(ref(ada(), `${R}/rankings/r1000/ada`), '[0,1,2,3,4,5,6,7]'))
    await assertSucceeds(remove(ref(ada(), `${R}/rankings/r0/ada`)))
    await assertSucceeds(remove(ref(mac(), `${R}/players/ada`)))
  })

  it('ingen kan skrive i et rom som ikke finnes, eller legge til andre felt', async () => {
    await assertFails(set(ref(ada(), `${R}/players/ada`), '{"name":"Ada"}'))
    await seed()
    await assertFails(set(ref(mac(), `${R}/tull`), 'x'))
    await assertFails(set(ref(ada(), `${R}/players/ada`), 'x'.repeat(400)))
  })

  it('alle kan lese et rom med koden, men ingen kan liste rommene', async () => {
    await seed()
    await assertSucceeds(get(ref(nobody(), R)))
    await assertFails(get(ref(ada(), 'rangeringshatten')))
  })

  describe('det faste rommet, 1210, med plassene fra Spillkveld', () => {
    const L = 'rom/1210/rangeringshatten'
    const cy = () => env.authenticatedContext('cy').database()
    const seats = (host = 'mac', b = 'bo') => env.withSecurityRulesDisabled((c) => set(ref(c.database(), 'rom/1210/spillkveld'), { host, created: 1, state: '{}', players: { a: { uid: 'ada', name: 'Ada' }, b: { uid: b, name: 'Bo' } } }))
    const seedLocked = () => env.withSecurityRulesDisabled((c) => set(ref(c.database(), L), { ...newRoom(), players: { ada: '{"name":"Ada"}' }, rankings: { r0: { ada: '[0]' }, r1: { ada: '[1]' } } }))

    it('bare TV-en i Spillkveld kan lage det', async () => {
      await assertFails(set(ref(mac(), L), newRoom()))
      await seats()
      await assertFails(set(ref(cy(), L), newRoom('cy')))
      await assertFails(set(ref(ada(), L), newRoom('ada')))
      await assertFails(set(ref(mac(), 'rom/1211/rangeringshatten'), newRoom()))
      await assertSucceeds(set(ref(mac(), L), newRoom()))
    })

    it('bare de tre enhetene kan lese og skrive', async () => {
      await seats(); await seedLocked()
      for (const db of [mac(), ada(), bo()]) await assertSucceeds(get(ref(db, L)))
      await assertFails(get(ref(cy(), L)))
      await assertFails(get(ref(nobody(), L)))
      await assertFails(set(ref(cy(), `${L}/players/cy`), '{"name":"Cy"}'))
      await assertFails(set(ref(cy(), `${L}/rankings/r0/cy`), '[0]'))
      await assertFails(set(ref(cy(), `${L}/host`), 'cy'))
      await assertFails(set(ref(ada(), `${L}/host`), 'ada'))
      await assertFails(set(ref(ada(), `${L}/rankings/r0/bo`), '[0]'))
      await assertSucceeds(set(ref(bo(), `${L}/players/bo`), '{"name":"Bo"}'))
      await assertSucceeds(set(ref(bo(), `${L}/rankings/r0/bo`), '[0]'))
      await assertFails(set(ref(ada(), `${L}/state`), '{}'))
      await assertSucceeds(set(ref(mac(), `${L}/state`), '{}'))
    })

    it('kan ikke slettes, men TV-en kan fjerne lister og spillere', async () => {
      await seats(); await seedLocked()
      await assertFails(remove(ref(mac(), L)))
      await assertFails(set(ref(mac(), L), newRoom()))
      await assertFails(remove(ref(mac(), `${L}/state`)))
      await assertFails(remove(ref(mac(), `${L}/host`)))
      await assertFails(remove(ref(ada(), `${L}/rankings`)))
      await assertSucceeds(update(ref(mac(), `${L}/rankings`), { r0: null }))
      await assertSucceeds(remove(ref(mac(), `${L}/rankings`)))
      await assertSucceeds(remove(ref(mac(), `${L}/players/ada`)))
    })

    it('følger med når plassene byttes i Spillkveld', async () => {
      await seats('tv2', 'cy'); await seedLocked()
      const tv2 = env.authenticatedContext('tv2').database()
      await assertFails(get(ref(mac(), L)))
      await assertFails(get(ref(bo(), L)))
      await assertSucceeds(get(ref(cy(), L)))
      await assertSucceeds(set(ref(tv2, `${L}/host`), 'tv2'))
      await assertSucceeds(set(ref(tv2, `${L}/state`), '{}'))
      await assertFails(set(ref(mac(), `${L}/state`), '{}'))
    })
  })
})

/**
 * The Hollow Bell (spill/hollow-bell-src): the PC writes the room in hollowbell/<CODE>,
 * the phone remote only writes hollowbell/<CODE>/input.
 */
const HB = 'rom/K7QM/hollowbell'
const hbRoom = (host: string) => ({ host, created: 1, state: '{"rev":1}' })
const hbInput = (from: string, extra: Record<string, unknown> = {}) => ({ choiceId: '2', rev: 1, from, at: 1, ...extra })

describe('hollowbell', () => {
  it('the PC creates and owns its room', async () => {
    await assertFails(set(ref(nobody(), HB), hbRoom('ada')))
    await assertFails(set(ref(ada(), HB), hbRoom('bo')))
    await assertSucceeds(set(ref(ada(), HB), hbRoom('ada')))
    await assertFails(set(ref(bo(), HB + '/state'), '{}'))
    await assertSucceeds(set(ref(ada(), HB + '/state'), '{"rev":2}'))
    await assertFails(set(ref(ada(), 'rom/abc/hollowbell'), hbRoom('ada')))
  })
  it('a phone can only write input, as itself, in a room that exists', async () => {
    await assertFails(set(ref(bo(), HB + '/input'), hbInput('bo')))
    await set(ref(ada(), HB), hbRoom('ada'))
    await assertSucceeds(set(ref(bo(), HB + '/input'), hbInput('bo')))
    await assertFails(set(ref(bo(), HB + '/input'), hbInput('ada')))
    await assertFails(set(ref(bo(), HB + '/input'), hbInput('bo', { extra: 1 })))
    await assertFails(set(ref(bo(), HB + '/input'), hbInput('bo', { choiceId: 'x'.repeat(40) })))
    await assertFails(set(ref(nobody(), HB + '/input'), hbInput('bo')))
  })
  it('only signed-in users can read a room, and rooms cannot be listed', async () => {
    await set(ref(ada(), HB), hbRoom('ada'))
    await assertSucceeds(get(ref(bo(), HB)))
    await assertFails(get(ref(nobody(), HB)))
    await assertFails(get(ref(ada(), 'hollowbell')))
  })
  it('the host can remove the room when the game closes', async () => {
    await set(ref(ada(), HB), hbRoom('ada'))
    await assertFails(remove(ref(bo(), HB)))
    await assertSucceeds(remove(ref(ada(), HB)))
  })
})

describe('hollowbell, two players', () => {
  // ada is the PC (owns the room and may manage it), bo and cy are phones
  const cy = () => env.authenticatedContext('cy').database();
  const seat = (who: string) => `${HB}/players/${who}`;
  it('each phone claims one seat for itself, and cannot take a seat that is taken', async () => {
    await assertFails(set(ref(bo(), seat('ingerid')), 'bo'));
    await set(ref(ada(), HB), hbRoom('ada'));
    await assertSucceeds(set(ref(bo(), seat('ingerid')), 'bo'));
    await assertFails(set(ref(nobody(), seat('kristian')), 'x'));
    await assertFails(set(ref(cy(), seat('ingerid')), 'cy'));
    await assertFails(set(ref(bo(), seat('kristian')), 'ada'));
    await assertSucceeds(set(ref(cy(), seat('kristian')), 'cy'));
    await assertFails(set(ref(bo(), `${HB}/players/someone`), 'bo'));
  });
  it('only the seat holder can send that seat\'s setup and choices', async () => {
    await set(ref(ada(), HB), hbRoom('ada'));
    await set(ref(bo(), seat('ingerid')), 'bo');
    await assertSucceeds(set(ref(bo(), `${HB}/setup/ingerid`), '{"house":"Ravenclaw"}'));
    await assertFails(set(ref(cy(), `${HB}/setup/ingerid`), '{}'));
    await assertFails(set(ref(bo(), `${HB}/setup/kristian`), '{}'));
    await assertFails(set(ref(bo(), `${HB}/setup/ingerid`), 'x'.repeat(400)));
    await assertSucceeds(set(ref(bo(), `${HB}/inputs/ingerid`), hbInput('bo')));
    await assertFails(set(ref(cy(), `${HB}/inputs/ingerid`), hbInput('cy')));
    await assertFails(set(ref(bo(), `${HB}/inputs/kristian`), hbInput('bo')));
    await assertFails(set(ref(bo(), `${HB}/inputs/ingerid`), hbInput('bo', { extra: 1 })));
  });
  it('the host can clear the room with all seats', async () => {
    await set(ref(ada(), HB), hbRoom('ada'));
    await set(ref(bo(), seat('ingerid')), 'bo');
    await assertSucceeds(remove(ref(ada(), HB)));
  });
});

/**
 * Det felles rommet for spillene (spill/felles): TV-en er host, de to mobilene sitter på plass a og b. Vanlige rom har en kode på fire bokstaver.
 * Koden 1210 er et fast rom som bare enhetene på de tre plassene kan lese.
 */
describe('spillkveld', () => {
  const cy = () => env.authenticatedContext('cy').database()
  const U = 'rom/KQMX/spillkveld', L = 'rom/1210/spillkveld'
  const room = (host = 'mac') => ({ host, created: 1, state: '{"phase":"menu"}' })
  const me = (uid: string, name = 'Navn') => ({ uid, name })
  const seedRoom = (path: string, extra = {}) => env.withSecurityRulesDisabled((c) => set(ref(c.database(), path), { ...room(), ...extra }))
  const full = { players: { a: me('ada'), b: me('bo') } }

  it('vanlige koder er fire bokstaver, og bare 1210 er lov med tall', async () => {
    await assertSucceeds(set(ref(mac(), U), room()))
    for (const c of ['KQM2', 'kqmx', 'KQMXX', '1211', '0000', 'KOLI']) await assertFails(set(ref(mac(), 'rom/' + c + '/spillkveld'), room()))
    await assertFails(set(ref(nobody(), 'rom/ABCD/spillkveld'), room()))
    await assertFails(set(ref(ada(), 'rom/ABCE/spillkveld'), room('mac')))
  })

  it('vanlige rom har åtte plasser, én per enhet, og ingen kan ta en opptatt plass', async () => {
    await assertFails(set(ref(ada(), `${U}/players/a`), me('ada')))
    await seedRoom(U)
    await assertSucceeds(set(ref(ada(), `${U}/players/a`), me('ada')))
    await assertFails(set(ref(ada(), `${U}/players/b`), me('ada')))
    await assertFails(set(ref(bo(), `${U}/players/a`), me('bo')))
    await assertFails(set(ref(bo(), `${U}/players/b`), me('ada')))
    await assertSucceeds(set(ref(bo(), `${U}/players/b`), me('bo')))
    await assertFails(set(ref(bo(), `${U}/players/h`), me('bo')))
    await assertSucceeds(set(ref(cy(), `${U}/players/h`), me('cy')))
    await assertFails(set(ref(cy(), `${U}/players/c`), me('cy')))
    await assertFails(set(ref(env.authenticatedContext('di').database(), `${U}/players/i`), me('di')))
    await assertSucceeds(set(ref(cy(), `${U}/answers/r1/h`), '0'))
    await assertFails(set(ref(ada(), `${U}/players/a`), me('ada', 'x'.repeat(21))))
    await assertFails(remove(ref(bo(), `${U}/players/a`)))
    await assertSucceeds(remove(ref(mac(), `${U}/players/a`)))
  })

  it('svar skrives bare fra egen plass, og verten kan bare slette dem', async () => {
    await seedRoom(U, full)
    await assertSucceeds(set(ref(ada(), `${U}/answers/r1/a`), '0'))
    await assertFails(set(ref(ada(), `${U}/answers/r1/b`), '0'))
    await assertFails(set(ref(cy(), `${U}/answers/r1/a`), '0'))
    await assertFails(set(ref(ada(), `${U}/answers/x1/a`), '0'))
    await assertFails(set(ref(ada(), `${U}/answers/r1/a`), 'x'.repeat(300)))
    await assertFails(remove(ref(bo(), `${U}/answers`)))
    await assertSucceeds(remove(ref(mac(), `${U}/answers`)))
  })

  it('bare verten endrer state og sletter rommet', async () => {
    await seedRoom(U, full)
    await assertFails(set(ref(ada(), `${U}/state`), '{}'))
    await assertSucceeds(set(ref(mac(), `${U}/state`), '{}'))
    await assertFails(set(ref(mac(), `${U}/tull`), '1'))
    await assertFails(remove(ref(ada(), U)))
    await assertFails(get(ref(ada(), 'spillkveld')))
    await assertSucceeds(remove(ref(mac(), U)))
  })

  it('det faste rommet kan ikke leses eller endres av andre', async () => {
    await seedRoom(L, full)
    for (const db of [mac(), ada(), bo()]) await assertSucceeds(get(ref(db, L)))
    await assertFails(get(ref(cy(), L)))
    await assertFails(get(ref(cy(), `${L}/host`)))
    await assertFails(set(ref(cy(), L), room('cy')))
    await assertFails(set(ref(cy(), `${L}/host`), 'cy'))
    await assertFails(set(ref(cy(), `${L}/players/a`), me('cy')))
    await assertFails(set(ref(cy(), `${L}/players/c`), me('cy')))
    await assertFails(set(ref(cy(), `${L}/answers/r1/c`), '0'))
    await assertFails(set(ref(cy(), `${L}/answers/r1/a`), '0'))
    await assertSucceeds(set(ref(ada(), `${L}/answers/r1/a`), '0'))
    await assertSucceeds(remove(ref(mac(), `${L}/answers`)))
    await assertSucceeds(set(ref(mac(), `${L}/state`), '{}'))
  })

  it('det faste rommet kan ikke slettes eller nullstilles, heller ikke av verten', async () => {
    await seedRoom(L, full)
    await assertFails(remove(ref(mac(), L)))
    await assertFails(set(ref(mac(), L), room()))
    await assertFails(remove(ref(mac(), `${L}/host`)))
    await assertFails(remove(ref(mac(), `${L}/state`)))
  })

  it('TV-en kan frigjøre en mobilplass, og en mobil kan frigjøre TV-en', async () => {
    await seedRoom(L, full)
    await assertFails(set(ref(cy(), `${L}/host`), ''))
    await assertSucceeds(remove(ref(mac(), `${L}/players/b`)))
    await assertSucceeds(set(ref(cy(), `${L}/players/b`), me('cy')))
    await assertFails(get(ref(bo(), L)))
    await assertSucceeds(set(ref(ada(), `${L}/host`), ''))
    await assertFails(get(ref(mac(), L)))
    await assertFails(set(ref(bo(), `${L}/host`), 'cy'))
    await assertSucceeds(set(ref(bo(), `${L}/host`), 'bo'))
  })
})

/** Brukte oppgaver, 👍/👎, egen modus og lagrede pakker (spill/felles/trekk.js og egen.js). */
describe('uendelige runder og egen modus', () => {
  const cy = () => env.authenticatedContext('cy').database()
  const U = 'rom/KQMX/spillkveld'
  const seed = (code = 'KQMX') => env.withSecurityRulesDisabled((c) => set(ref(c.database(), 'rom/' + code + '/spillkveld'), { host: 'mac', created: 1, state: '{}', players: { a: { uid: 'ada', name: 'Ada' }, b: { uid: 'bo', name: 'Bo' } } }))

  it('bare TV-en skriver brukte og sperrede oppgaver', async () => {
    await seed()
    for (const k of ['brukt', 'sperret']) {
      await assertSucceeds(set(ref(mac(), `${U}/${k}/men`), '["men1"]'))
      await assertFails(set(ref(ada(), `${U}/${k}/men`), '[]'))
      await assertFails(set(ref(mac(), `${U}/${k}/MEN-1`), '[]'))
      await assertFails(set(ref(mac(), `${U}/${k}/men`), 'x'.repeat(40000)))
    }
  })
  it('tegninger skrives bare fra egen plass, og TV-en rydder', async () => {
    await seed()
    await assertSucceeds(set(ref(ada(), `${U}/tegninger/a`), '{"r":1,"f":0,"s":[]}'))
    await assertFails(set(ref(ada(), `${U}/tegninger/b`), '{}'))
    await assertFails(set(ref(cy(), `${U}/tegninger/a`), '{}'))
    await assertFails(set(ref(cy(), `${U}/tegninger/c`), '{}'))
    await assertFails(set(ref(ada(), `${U}/tegninger/a`), 'x'.repeat(8000)))
    await assertFails(set(ref(ada(), `${U}/tegninger/a`), { x: 1 }))
    await assertFails(remove(ref(bo(), `${U}/tegninger`)))
    await assertSucceeds(remove(ref(mac(), `${U}/tegninger`)))
  })
  it('👍 og 👎 skrives bare fra egen plass', async () => {
    await seed()
    await assertSucceeds(set(ref(ada(), `${U}/vurdert/men~m1~2~3/a`), '-1'))
    await assertSucceeds(set(ref(ada(), `${U}/vurdert/men~m1~2~3/a`), '1'))
    await assertSucceeds(remove(ref(ada(), `${U}/vurdert/men~m1~2~3/a`)))
    await assertFails(set(ref(ada(), `${U}/vurdert/men1/b`), '1'))
    await assertFails(set(ref(cy(), `${U}/vurdert/men1/a`), '1'))
    await assertFails(set(ref(ada(), `${U}/vurdert/men1/a`), '2'))
    await assertFails(set(ref(ada(), `${U}/vurdert/${'x'.repeat(81)}/a`), '1'))
  })
  it('egne oppgaver leses bare av forfatteren og TV-en', async () => {
    for (const code of ['KQMX', '1210']) {
      await seed(code)
      const E = 'egne/' + code
      await assertSucceeds(set(ref(ada(), E + '/a'), '{"o":[]}'))
      await assertFails(set(ref(ada(), E + '/b'), '{}'))
      await assertFails(set(ref(cy(), E + '/a'), '{}'))
      await assertFails(set(ref(ada(), E + '/a'), 'x'.repeat(8000)))
      await assertSucceeds(get(ref(ada(), E + '/a')))
      await assertFails(get(ref(bo(), E + '/a')))
      await assertFails(get(ref(bo(), E)))
      await assertFails(get(ref(cy(), E)))
      await assertSucceeds(get(ref(mac(), E)))
      await assertSucceeds(set(ref(mac(), E + '/pott'), '{"o":[]}'))
      await assertFails(get(ref(ada(), E + '/pott')))
      await assertFails(set(ref(ada(), E + '/pott'), '{}'))
      await assertFails(set(ref(mac(), E + '/a'), '{}'))
      await assertFails(set(ref(mac(), E + '/pott'), 'x'.repeat(60000)))
      await assertFails(remove(ref(bo(), E)))
      await assertSucceeds(remove(ref(mac(), E)))
    }
    await assertFails(set(ref(ada(), 'egne/ABCD/a'), '{}'))
  })
  it('en pakke kan leses av alle med koden, men ikke listes, endres eller slettes', async () => {
    const P = 'pakker/ABCDEFGHJK', pakke = () => ({ navn: 'Vår', laget: serverTimestamp(), innhold: '{"o":[]}' })
    await assertFails(set(ref(nobody(), P), pakke()))
    await assertFails(set(ref(ada(), 'pakker/ABC'), pakke()))
    await assertFails(set(ref(ada(), P), { ...pakke(), navn: '' }))
    await assertFails(set(ref(ada(), P), { ...pakke(), navn: 'x'.repeat(41) }))
    await assertFails(set(ref(ada(), P), { ...pakke(), eier: 'ada' }))
    await assertFails(set(ref(ada(), P), { ...pakke(), laget: 1 }))
    await assertFails(set(ref(ada(), P), { ...pakke(), innhold: 'x'.repeat(60000) }))
    await assertSucceeds(set(ref(ada(), P), pakke()))
    await assertFails(set(ref(ada(), P), pakke()))
    await assertFails(set(ref(ada(), P + '/navn'), 'Ny'))
    await assertFails(remove(ref(ada(), P)))
    await assertSucceeds(get(ref(cy(), P)))
    await assertFails(get(ref(nobody(), P)))
    await assertFails(get(ref(cy(), 'pakker')))
  })
})

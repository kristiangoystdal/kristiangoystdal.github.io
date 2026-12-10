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
/** di er innlogget, men har aldri fått passordet til det låste rommet. */
const di = () => env.authenticatedContext('di').database()
/** Låser et rom: passordet i pins/<kode>, og de oppgitte enhetene har skrevet det i access/<kode>. */
const lock = (uids: string[], code = '1210') => env.withSecurityRulesDisabled((c) => update(ref(c.database()), {
  [`pins/${code}`]: 'hemmelig',
  ...Object.fromEntries(uids.map((u) => [`access/${code}/${u}`, 'hemmelig'])),
}))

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

  it('koden må ha fire tegn, store bokstaver eller tall', async () => {
    await assertSucceeds(set(ref(mac(), 'rom/KQQ2/rangeringshatten'), newRoom()))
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

  it('innloggede kan lese et rom med koden, men ingen kan liste rommene', async () => {
    await seed()
    await assertSucceeds(get(ref(ada(), R)))
    await assertFails(get(ref(nobody(), R)))
    await assertFails(get(ref(ada(), 'rom')))
  })

  // I et låst rom gir passordet skrivetilgang til hele rommet. Reglene lenger ned kan ikke ta den tilbake.
  describe('det faste, låste rommet, 1210', () => {
    const L = 'rom/1210/rangeringshatten'
    const seedLocked = () => env.withSecurityRulesDisabled((c) => set(ref(c.database(), L), { ...newRoom(), players: { ada: '{"name":"Ada"}' }, rankings: { r0: { ada: '[0]' }, r1: { ada: '[1]' } } }))
    beforeEach(() => lock(['mac', 'ada', 'bo']))

    it('bare enheter med passordet kan lage det, med seg selv som vert', async () => {
      await assertFails(set(ref(di(), L), newRoom('di')))
      await assertFails(set(ref(ada(), L), newRoom('mac')))
      await assertSucceeds(set(ref(mac(), L), newRoom()))
    })

    it('bare enheter med passordet kan lese og skrive', async () => {
      await seedLocked()
      for (const db of [mac(), ada(), bo()]) await assertSucceeds(get(ref(db, L)))
      await assertFails(get(ref(di(), L)))
      await assertFails(get(ref(nobody(), L)))
      await assertFails(set(ref(di(), `${L}/players/di`), '{"name":"Di"}'))
      await assertFails(set(ref(di(), `${L}/rankings/r0/di`), '[0]'))
      await assertFails(set(ref(di(), `${L}/host`), 'di'))
      await assertFails(set(ref(di(), `${L}/state`), '{}'))
      await assertFails(set(ref(ada(), `${L}/host`), 'bo'))
      await assertSucceeds(set(ref(bo(), `${L}/players/bo`), '{"name":"Bo"}'))
      await assertSucceeds(set(ref(bo(), `${L}/rankings/r0/bo`), '[0]'))
      await assertSucceeds(set(ref(ada(), `${L}/state`), '{}'))
    })

    it('kan ikke slettes, men lister og spillere kan fjernes', async () => {
      await seedLocked()
      await assertFails(remove(ref(mac(), L)))
      await assertFails(remove(ref(mac(), `${L}/state`)))
      await assertFails(remove(ref(mac(), `${L}/host`)))
      await assertFails(remove(ref(di(), `${L}/rankings`)))
      await assertSucceeds(update(ref(mac(), `${L}/rankings`), { r0: null }))
      await assertSucceeds(remove(ref(mac(), `${L}/rankings`)))
      await assertSucceeds(remove(ref(mac(), `${L}/players/ada`)))
    })
  })
})

describe('låste rom', () => {
  it('tilgang krever riktig passord, og passordet kan verken leses eller byttes', async () => {
    await assertSucceeds(set(ref(ada(), 'pins/1210'), 'hemmelig'))
    await assertFails(set(ref(bo(), 'pins/1210'), 'noeannet'))
    await assertFails(get(ref(ada(), 'pins/1210')))
    await assertFails(set(ref(bo(), 'access/1210/bo'), 'feil'))
    await assertFails(set(ref(bo(), 'access/1210/ada'), 'hemmelig'))
    await assertSucceeds(set(ref(bo(), 'access/1210/bo'), 'hemmelig'))
  })
})

/**
 * The Hollow Bell (spill/hollow-bell-src): only played in the locked room, rom/1210/hollowbell.
 * Every device with the password may write anywhere in it; the validation rules still apply.
 */
const HB = 'rom/1210/hollowbell'
const hbRoom = (host: string) => ({ host, created: 1, state: '{"rev":1}' })
const hbInput = (from: string, extra: Record<string, unknown> = {}) => ({ choiceId: '2', rev: 1, from, at: 1, ...extra })

describe('hollowbell', () => {
  beforeEach(() => lock(['ada', 'bo', 'cy']))

  it('the PC creates the room, only in the locked code', async () => {
    await assertFails(set(ref(nobody(), HB), hbRoom('ada')))
    await assertFails(set(ref(di(), HB), hbRoom('di')))
    await assertFails(set(ref(ada(), HB), hbRoom('bo')))
    await assertSucceeds(set(ref(ada(), HB), hbRoom('ada')))
    await assertFails(set(ref(di(), HB + '/state'), '{}'))
    await assertSucceeds(set(ref(ada(), HB + '/state'), '{"rev":2}'))
    await assertFails(set(ref(ada(), 'rom/K7QM/hollowbell'), hbRoom('ada')))
  })
  it('a phone can only send input as itself, in a room that exists', async () => {
    await assertFails(set(ref(bo(), HB + '/input'), hbInput('bo')))
    await set(ref(ada(), HB), hbRoom('ada'))
    await assertSucceeds(set(ref(bo(), HB + '/input'), hbInput('bo')))
    await assertFails(set(ref(bo(), HB + '/input'), hbInput('ada')))
    await assertFails(set(ref(bo(), HB + '/input'), hbInput('bo', { extra: 1 })))
    await assertFails(set(ref(bo(), HB + '/input'), hbInput('bo', { choiceId: 'x'.repeat(40) })))
    await assertFails(set(ref(di(), HB + '/input'), hbInput('di')))
  })
  it('only devices with the password can read the room, and rooms cannot be listed', async () => {
    await set(ref(ada(), HB), hbRoom('ada'))
    await assertSucceeds(get(ref(bo(), HB)))
    await assertFails(get(ref(di(), HB)))
    await assertFails(get(ref(nobody(), HB)))
    await assertFails(get(ref(ada(), 'rom')))
  })
  it('the locked room cannot be removed', async () => {
    await set(ref(ada(), HB), hbRoom('ada'))
    await assertFails(remove(ref(bo(), HB)))
    await assertFails(remove(ref(ada(), HB)))
  })
})

describe('hollowbell, two players', () => {
  // ada is the PC, bo and cy are phones
  const cy = () => env.authenticatedContext('cy').database();
  const seat = (who: string) => `${HB}/players/${who}`;
  beforeEach(() => lock(['ada', 'bo', 'cy']))

  it('a phone claims a seat for itself, and another phone can take it over', async () => {
    await assertFails(set(ref(bo(), seat('ingerid')), 'bo'));
    await set(ref(ada(), HB), hbRoom('ada'));
    await assertSucceeds(set(ref(bo(), seat('ingerid')), 'bo'));
    await assertFails(set(ref(di(), seat('kristian')), 'di'));
    await assertFails(set(ref(bo(), seat('kristian')), 'ada'));
    await assertSucceeds(set(ref(cy(), seat('ingerid')), 'cy'));
    await assertFails(set(ref(bo(), `${HB}/players/someone`), 'bo'));
  });
  it('setup and choices need the password and must be valid', async () => {
    await set(ref(ada(), HB), hbRoom('ada'));
    await set(ref(bo(), seat('ingerid')), 'bo');
    await assertSucceeds(set(ref(bo(), `${HB}/setup/ingerid`), '{"house":"Ravenclaw"}'));
    await assertFails(set(ref(di(), `${HB}/setup/ingerid`), '{}'));
    await assertFails(set(ref(bo(), `${HB}/setup/ingerid`), 'x'.repeat(400)));
    await assertSucceeds(set(ref(bo(), `${HB}/inputs/ingerid`), hbInput('bo')));
    await assertFails(set(ref(di(), `${HB}/inputs/ingerid`), hbInput('di')));
    await assertFails(set(ref(bo(), `${HB}/inputs/ingerid`), hbInput('bo', { extra: 1 })));
  });
});

/**
 * Det felles rommet for spillene (spill/felles): TV-en er host, de to mobilene sitter på plass a og b. Koden er fire tegn.
 * 1210 er et fast rom som er låst med passord.
 */
describe('spillkveld', () => {
  const cy = () => env.authenticatedContext('cy').database()
  const U = 'rom/KQMX/spillkveld', L = 'rom/1210/spillkveld'
  const room = (host = 'mac') => ({ host, created: 1, state: '{"phase":"menu"}' })
  const me = (uid: string, name = 'Navn') => ({ uid, name })
  const seedRoom = (path: string, extra = {}) => env.withSecurityRulesDisabled((c) => set(ref(c.database(), path), { ...room(), ...extra }))
  const full = { players: { a: me('ada'), b: me('bo') } }

  it('koden er fire tegn, store bokstaver eller tall', async () => {
    await assertSucceeds(set(ref(mac(), U), room()))
    for (const c of ['KQM2', '1211']) await assertSucceeds(set(ref(mac(), 'rom/' + c + '/spillkveld'), room()))
    for (const c of ['kqmx', 'KQMXX']) await assertFails(set(ref(mac(), 'rom/' + c + '/spillkveld'), room()))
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

  it('det faste rommet kan bare leses og endres med passordet', async () => {
    await lock(['mac', 'ada', 'bo'])
    await seedRoom(L, full)
    for (const db of [mac(), ada(), bo()]) await assertSucceeds(get(ref(db, L)))
    await assertFails(get(ref(di(), L)))
    await assertFails(get(ref(di(), `${L}/host`)))
    await assertFails(set(ref(di(), L), room('di')))
    await assertFails(set(ref(di(), `${L}/host`), 'di'))
    await assertFails(set(ref(di(), `${L}/players/a`), me('di')))
    await assertFails(set(ref(di(), `${L}/answers/r1/a`), '0'))
    await assertFails(set(ref(ada(), `${L}/players/c`), me('ada')))
    await assertSucceeds(set(ref(ada(), `${L}/answers/r1/a`), '0'))
    await assertSucceeds(remove(ref(mac(), `${L}/answers`)))
    await assertSucceeds(set(ref(mac(), `${L}/state`), '{}'))
  })

  it('det faste rommet kan ikke slettes', async () => {
    await lock(['mac'])
    await seedRoom(L, full)
    await assertFails(remove(ref(mac(), L)))
    await assertFails(remove(ref(mac(), `${L}/host`)))
    await assertFails(remove(ref(mac(), `${L}/state`)))
  })

  it('en mobilplass kan frigjøres og tas på nytt, og en mobil kan frigjøre TV-en', async () => {
    await lock(['mac', 'ada', 'bo', 'cy'])
    await seedRoom(L, full)
    await assertFails(set(ref(di(), `${L}/host`), ''))
    await assertSucceeds(remove(ref(mac(), `${L}/players/b`)))
    await assertSucceeds(set(ref(cy(), `${L}/players/b`), me('cy')))
    await assertSucceeds(set(ref(ada(), `${L}/host`), ''))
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

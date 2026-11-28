import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { get, ref, remove, set } from 'firebase/database'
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
const R = 'rangeringshatten/K7QM'
const newRoom = (host = 'mac') => ({ host, created: 1, state: '{"phase":"lobby"}' })
const seed = () => env.withSecurityRulesDisabled((c) => set(ref(c.database(), R), newRoom()))

describe('rangeringshatten', () => {
  it('innloggede kan lage et rom med seg selv som vert', async () => {
    await assertSucceeds(set(ref(mac(), R), newRoom()))
    await assertFails(set(ref(nobody(), 'rangeringshatten/K7QN'), newRoom()))
    await assertFails(set(ref(ada(), 'rangeringshatten/K7QP'), newRoom('mac')))
    await assertFails(set(ref(ada(), 'rangeringshatten/K7QR'), { host: 'ada', created: 1 }))
  })

  it('koden må ha fire tegn uten de som er lette å forveksle', async () => {
    await assertFails(set(ref(mac(), 'rangeringshatten/K7Q0'), newRoom()))
    await assertFails(set(ref(mac(), 'rangeringshatten/k7qm'), newRoom()))
    await assertFails(set(ref(mac(), 'rangeringshatten/K7QMX'), newRoom()))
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
})

/**
 * The Hollow Bell (spill/hollow-bell-src): the PC writes the room in hollowbell/<CODE>,
 * the phone remote only writes hollowbell/<CODE>/input.
 */
const HB = 'hollowbell/K7QM2P'
const hbRoom = (host: string) => ({ host, created: 1, state: '{"rev":1}' })
const hbInput = (from: string, extra: Record<string, unknown> = {}) => ({ choiceId: '2', rev: 1, from, at: 1, ...extra })

describe('hollowbell', () => {
  it('the PC creates and owns its room', async () => {
    await assertFails(set(ref(nobody(), HB), hbRoom('ada')))
    await assertFails(set(ref(ada(), HB), hbRoom('bo')))
    await assertSucceeds(set(ref(ada(), HB), hbRoom('ada')))
    await assertFails(set(ref(bo(), HB + '/state'), '{}'))
    await assertSucceeds(set(ref(ada(), HB + '/state'), '{"rev":2}'))
    await assertFails(set(ref(ada(), 'hollowbell/abc'), hbRoom('ada')))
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

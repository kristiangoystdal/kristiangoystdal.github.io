// Spillene under /spill/ deler én app og ett rom. TV-en er verten, mobilene er spillerne på plass a–h.
import * as S from './sync.js';
import { askOvertake } from './overta.js';
import { GAMES, TASKS } from './packs.js';
import * as R from './rank.js';
import * as F from './forms.js';
import * as T from './turn.js';
import * as K from './trekk.js';
import * as E from './egen.js';
import * as H from './hjerne.js';
import * as O from './ord.js';
import * as D from './tegn.js';
import * as M from './midt.js';
import { sfx, setMuted, unlock, lydkontekst } from './sound.js';
import * as Julemusikk from './julemusikk.js';
import { Sorter } from './sorter.js';
import { registrer } from './komponenter.js';

const { createApp, provide, ref, computed, watch, onMounted, onBeforeUnmount } = Vue;

const SESSION = 'spill-session-v1';
const NAME = 'spill-name-v1';
const SECONDS = 30;
const FIGHT_SECONDS = 60;
const PREP_SECONDS = 6; // før klokka i Forsvareren starter av seg selv
const DRAW_SECONDS = 90; // Halv tegning
const SOLD_SECONDS = 10; // uten nytt bud i den åpne auksjonen
const COMMANDS = 99999; // «runden» der mobilene legger beskjeder til TV-en
const params = new URLSearchParams(location.search);
const EMU = params.has('emu');
// Pausene før noe skjer av seg selv. Korte i testene.
const WAIT = EMU ? { ready: 250, vote: 350, reveal: 350, prep: 1, draw: 15 } : { ready: 1500, vote: 1800, reveal: 900, prep: PREP_SECONDS, draw: DRAW_SECONDS };
// Antall Men-runder i testene.
const MEN = EMU && params.has('men') ? Number(params.get('men')) : null;

const OLD_SESSION = 'uenig-session-v1', OLD_NAME = 'uenig-name-v1'; // før spillene ble delt opp
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const save = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privat modus */ } };
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const MIN = 2;
// Fasene der en runde pågår, og der resultatet vises.
const PAGAR = ['ask', 'argue', 'form', 'rank', 'auction', 'hjerne', 'midt'];
const GJETT = ['pris', 'bytt', 'oy', 'hundre']; // to spillere: gjett den andre
const FERDIG = ['reveal', 'formreveal', 'lists', 'turndone', 'hjerneferdig', 'midtferdig'];
/** Spill der alle velger ett av noen faste svar. */
const erValg = (g) => !g.duell && !g.rang && !g.motor && !g.tur && !g.egen && !g.hjerne && !g.midt;
const GAME = Object.fromEntries(GAMES.map((g) => [g.id, g]));
// Siden spill/<mappe>/ åpner rett i ett spill.
const PRESET = GAME[document.documentElement.dataset.spill] ? document.documentElement.dataset.spill : null;
const BASE = new URL('.', document.baseURI);
// Juleutgaven: spill/jul/ slår den på for hele rommet, og oversikten spill/ slår den av. Siden til ett spill beholder den.
const JULSIDE = document.documentElement.dataset.jul !== undefined;
const TASK = Object.fromEntries(TASKS.map((t) => [t.id, t]));

// vote: alle stemmer på neste spill. I menu og etter en runde melder alle seg klare først (svar i runde + 1).
// fase: menu | vote | argue (Forsvareren snakker) | ask | reveal | score
// rangering: rank (begge svarer, rank.step sier på hva) | lists (listene på TV-en)
// fase 3: form (begge svarer) | formreveal (result: { answers, sim, gained })
// egen modus: egenlengde | egenskriv | egenferdig, og ellers vanlige runder. state.egen følger med (se egen.js). Selve tekstene ligger
// utenfor rommet til de trekkes. task er hele oppgaven (se trekk.js), så mobilene trenger ikke innholdet.
// midt (state.midt.steg: hint, gjett) | midtferdig, se midt.js
// hjerne (alle skriver et ord, se hjerne.js) | hjerneferdig. Halv tegning er en form: state.tegn er { end, grupper }, se tegn.js
// fase 4: auction (se turn.js) | turndone. Auksjonen ligger i state.turn
// rank: { step: blind | full | swap | again, order, lists: {a, b}, sims: [], fight, end, swaps, moved, done: [] }
// TV-en styres ikke. Verten går videre av seg selv, og mobilene sender beskjeder (cmd teller dem).
// home: spillet dere er inne i, eller null for oversikten
const freshState = (home = null) => ({ phase: 'menu', cmd: 0, muted: false, home, round: 0, mode: null, game: null, task: null, duel: null, rank: null, turn: null, hjerne: null, tegn: null, midt: null, midtGiver: null, result: null, used: [], egen: null, av: null, pakker: [], jul: JULSIDE, stats: {}, points: {} });

registrer(createApp({
  components: { Sorter },
  setup() {
    const screen = ref('start'); // start | busy | host | player
    const error = ref('');
    const busyText = ref('');
    const uid = ref(null);
    const code = ref('');
    const data = ref(null);
    const name = ref(load(NAME) || load(OLD_NAME) || '');
    const joinCode = ref(S.cleanCode(params.get('rom')));
    const pin = ref('');
    const confirming = ref('');
    const sending = ref(false);
    const now = ref(Date.now());
    let unwatch = null;

    /* ---------- Det vi vet om rommet ---------- */
    const st = computed(() => {
      const s = { ...freshState(), jul: false, ...(parse(data.value && data.value.state) || {}) };
      // Før oppdelingen lå poengene samlet. De kom fra Forsvareren og Hvor enig?, og beholdes samlet.
      if (typeof s.points.a === 'number') s.points = s.points.a || s.points.b ? { forsvarer: s.points } : {};
      // Spillet dere var i, kan være fjernet siden sist.
      if ((s.game && !GAME[s.game]) || (typeof s.task === 'string' && !TASK[s.task])) Object.assign(s, { phase: 'menu', mode: null, game: null, task: null, duel: null, rank: null, turn: null, result: null });
      if (typeof s.task === 'string') s.task = K.fraTask(TASK[s.task]);
      if (s.home && !GAME[s.home]) s.home = null;
      return s;
    });
    const locked = computed(() => S.isLocked(code.value));
    const seats = computed(() => {
      const p = (data.value && data.value.players) || {};
      return S.seatsIn(code.value).map((seat) => ({ seat, name: p[seat] ? p[seat].name : '', uid: p[seat] ? p[seat].uid : null }));
    });
    /** De som er med i rommet. */
    const players = computed(() => seats.value.filter((x) => x.uid));
    /** De som er med i runden. Kommer noen til underveis, er de med fra neste. */
    const active = computed(() => players.value.filter((x) => ['menu', 'vote'].includes(st.value.phase) || !st.value.seats || st.value.seats.includes(x.seat)));
    const ids = computed(() => active.value.map((x) => x.seat));
    const two = computed(() => ids.value.length === 2);
    /** Den andre, når dere er to. */
    const other = (seat) => ids.value.find((x) => x !== seat);
    const nameOf = (seat) => (seats.value.find((x) => x.seat === seat) || {}).name || 'Spiller';
    const othersName = (seat) => (two.value && ids.value.includes(seat) ? nameOf(other(seat)) : 'de andre');
    const full = computed(() => players.value.length >= MIN);
    /** Romkoden vises stort til første avstemning, siden som en liten merkelapp. */
    const lobby = computed(() => !full.value || (st.value.phase === 'menu' && !st.value.round && !locked.value));
    const mySeat = computed(() => (seats.value.find((x) => x.uid === uid.value) || {}).seat || null);
    const game = computed(() => GAME[st.value.game] || null);
    /** Oppgaven slik spillmotorene bruker den. */
    const task = computed(() => (st.value.task ? { id: st.value.task.id, spill: st.value.task.spill, kilde: st.value.task.kilde, ...st.value.task.innhold } : null));
    const options = computed(() => {
      if (!game.value) return [];
      if (game.value.rang || game.value.motor || game.value.tur || game.value.hjerne || game.value.midt || game.value.egen) return [];
      if (game.value.valg === 'oppgave') return task.value ? task.value.items.map((text, i) => ({ id: String(i), text })) : [];
      if (game.value.valg === 'personer') return active.value.map((x) => ({ id: x.seat, text: x.name, seat: x.seat }));
      return game.value.valg.map((text, i) => ({ id: String(i), text }));
    });
    const optionText = (id) => (options.value.find((o) => o.id === id) || {}).text || '';
    const answers = computed(() => {
      const raw = ((data.value && data.value.answers) || {})['r' + st.value.round] || {};
      return Object.fromEntries(Object.entries(raw).filter(([, v]) => options.value.some((o) => o.id === v)));
    });
    /** Plassene som skal svare denne runden. I Forsvareren svarer bare dommerne. */
    const voters = computed(() => ids.value.filter((x) => !st.value.duel || x !== st.value.duel.seat));
    const allIn = computed(() => voters.value.length > 0 && voters.value.every((s) => answers.value[s] !== undefined));
    /* ---------- Rangering ---------- */
    const rank = computed(() => st.value.rank || null);
    const rankRaw = computed(() => ((data.value && data.value.answers) || {})['r' + st.value.round] || {});
    /** Svaret fra én plass på steget vi er på: plasser så langt, et bytte eller en ny liste. */
    const rankAnswer = (seat) => {
      const k = rank.value, raw = rankRaw.value[seat];
      if (!k || raw === undefined) return k && k.step === 'blind' ? [] : null;
      if (k.step === 'blind') return R.readPlaced(raw);
      if (k.step === 'swap') return R.readSwap(raw, k.lists[other(seat)] || []);
      return R.readList(raw);
    };
    const rankDone = (seat) => { const x = rankAnswer(seat); return rank.value && rank.value.step === 'blind' ? x.length === R.SIZE : !!x; };
    const rankAllIn = computed(() => st.value.phase === 'rank' && !!rank.value && ids.value.length > 1 && ids.value.every(rankDone));
    const rankStatus = (seat) => (rankDone(seat) ? 'Klar' : rank.value.step === 'blind' ? `${rankAnswer(seat).length} av ${R.SIZE}` : 'Tenker …');
    const sim = computed(() => (rank.value && rank.value.sims.length ? rank.value.sims[rank.value.sims.length - 1] : null));
    const simBefore = computed(() => (rank.value && rank.value.sims.length > 1 ? rank.value.sims[rank.value.sims.length - 2] : null));
    const fightLeft = computed(() => (rank.value && rank.value.end ? Math.max(0, Math.min(FIGHT_SECONDS, Math.ceil((rank.value.end - now.value) / 1000))) : FIGHT_SECONDS));
    const did = (twist) => !!rank.value && rank.value.done.includes(twist);
    /** Linjene mellom listene på TV-en (100 × 800). */
    const links = computed(() => {
      if (!two.value || !rank.value || !rank.value.lists) return [];
      const [a, b] = ids.value.map((x) => rank.value.lists[x]);
      return a && b ? a.map((item, i) => ({ item, y1: i * 100 + 50, y2: b.indexOf(item) * 100 + 50 })) : [];
    });
    const isHot = (item) => !!rank.value && (rank.value.fight === item || (rank.value.swaps && Object.values(rank.value.swaps).some((x) => x.item === item)));
    const movedText = computed(() => {
      const m = rank.value && rank.value.moved;
      if (!m) return '';
      const most = Math.max(...Object.values(m)), who = Object.keys(m).filter((x) => m[x] === most);
      if (!most) return 'Ingen flyttet noe som helst.';
      return who.length > 1 ? `${who.map(nameOf).join(' og ')} flyttet like mye.` : `${nameOf(who[0])} flyttet seg mest.`;
    });

    /* ---------- Skala, Plukk og Poeng ---------- */
    const motor = computed(() => (game.value && game.value.motor) || null);
    /* ---------- Halv tegning ---------- */
    const tegning = (seat) => D.les(((data.value && data.value.tegninger) || {})[seat], st.value.round);
    const tegnLeft = computed(() => (st.value.tegn ? Math.max(0, Math.ceil((st.value.tegn.end - now.value) / 1000)) : 0));
    /** Figurene på TV-en: delene under hverandre, med strekene til hver. */
    const figurer = computed(() => (motor.value === 'tegn' && st.value.phase === 'formreveal' && st.value.tegn ? st.value.tegn.grupper.map((g) => g.map((seat) => ({ seat, streker: (tegning(seat) || { streker: [] }).streker }))) : []));
    const formAnswer = (seat) => (motor.value === 'tegn' ? ((x) => (x && x.ferdig ? x.streker : null))(tegning(seat)) : motor.value && task.value ? F.read(motor.value, (((data.value && data.value.answers) || {})['r' + st.value.round] || {})[seat], task.value) : null);
    const formAllIn = computed(() => st.value.phase === 'form' && ids.value.length > 1 && ids.value.every((x) => formAnswer(x) !== null));
    const formSaid = (seat) => (st.value.phase === 'formreveal' && st.value.result ? st.value.result.answers[seat] : null);
    /** Tingene en spiller valgte, i Øde øy. Felles ting kommer først. */
    const said = computed(() => ids.value.map(formSaid).filter((x) => x !== null && x !== undefined));
    const picksOf = (seat) => formSaid(seat).map((i) => ({ text: task.value.items[i], common: said.value.every((x) => x.includes(i)) })).sort((x, y) => y.common - x.common);
    /** Behold, bytt, kast: tingen for hver skjebne. */
    const rolesOf = (seat) => F.ROLES.map((role, k) => ({ role, text: task.value.items[formSaid(seat).indexOf(k)], common: said.value.every((x) => x.indexOf(k) === formSaid(seat).indexOf(k)) }));
    const formVerdict = computed(() => {
      const x = st.value.result;
      if (st.value.phase !== 'formreveal' || !x || !motor.value) return null;
      const v = Object.values(x.answers), pair = v.length === 2, spread = (a) => Math.max(...a) - Math.min(...a);
      const text = {
        skala: () => { const d = spread(v.map((y) => y.own)); return !d ? 'Samme tall.' : pair ? `${d} fra hverandre.` : `${d} mellom høyeste og laveste.`; },
        pris: () => (!spread(v) ? 'Samme pris.' : v.some((y) => y < 0) ? (pair ? 'Den ene er ikke til salgs.' : 'Ikke alle er til salgs.') : pair ? `${F.kroner(spread(v))} fra hverandre.` : `${F.kroner(spread(v))} mellom høyeste og laveste.`),
        bytt: () => { const n = v[0].filter((y, i) => v.every((z) => z[i] === y)).length; return n === 3 ? 'Samme skjebne for alle tre.' : n ? 'Enige om én av tre.' : 'Ikke enige om noen.'; },
        oy: () => `${v[0].filter((i) => v.every((z) => z.includes(i))).length} av ${F.PICKS} er felles.`,
        liste: () => { const n = new Set([...match.value.hit].map((id) => match.value.group[id])).size; return n ? `${n} treff. Er to svar like? Trykk på dem på mobilen.` : 'Ingen treff. Er to svar like? Trykk på dem på mobilen.'; },
        kart: () => { const k = farthest.value; return k === null ? '' : `Lengst fra hverandre: ${task.value.items[k]}.`; },
        kjenner: () => { const t = Object.entries(F.treff(x.answers)).filter(([, ok]) => ok).map(([s]) => nameOf(s)); return !t.length ? 'Ingen gjettet riktig.' : t.length === v.length ? (pair ? 'Begge gjettet riktig.' : 'Alle gjettet riktig.') : `${t.join(' og ')} gjettet riktig.`; },
        tegn: () => 'Hvem er kunstneren? Diskuter.',
        hundre: () => (pair ? `${x.sim} av 100 poeng ligger likt.` : 'Snittet av alle par.')
      }[motor.value]();
      if (motor.value === 'tegn') return { title: 'Slik ble det', text, agree: false, apart: false };
      return { title: `${x.sim} % ${motor.value === 'kjenner' ? 'treff' : 'like'}`, text, agree: x.sim === 100, apart: x.sim < 50 };
    });

    /* ---------- Topp fem og Kartet ---------- */
    const match = computed(() => (motor.value === 'liste' && st.value.result && st.value.phase === 'formreveal' ? F.matchLists(st.value.result.answers, st.value.result.merges || []) : { group: {}, hit: new Set(), sim: 0 }));
    const mergePick = ref(null);
    /** Mobilen: trykk på to svar fra ulike spillere for å godkjenne dem som like, eller på et godkjent par for å angre. */
    function mergeTap(id) {
      const a = mergePick.value;
      if (a === null || a === id || a[0] === id[0]) { mergePick.value = a === id ? null : id; return; }
      mergePick.value = null;
      command(`merge ${a} ${id}`);
    }
    function merge(a, id) {
      const r = st.value.result;
      if (st.value.phase !== 'formreveal' || motor.value !== 'liste' || match.value.group[a] === undefined || match.value.group[id] === undefined || a[0] === id[0]) return;
      const old = r.merges || [], same = ([x, y]) => (x === a && y === id) || (x === id && y === a);
      const merges = old.some(same) ? old.filter((p) => !same(p)) : match.value.group[a] === match.value.group[id] ? old : [...old, [a, id]];
      if (merges === old) return;
      const sim = F.matchLists(r.answers, merges).sim, s = st.value.stats[st.value.game];
      // Poengene følger de godkjente parene: det som alt er gitt, byttes ut.
      const gitt = F.listePoeng(r.answers, merges), for_ = r.gained || F.listePoeng(r.answers, old);
      const points = addPointsTo(st.value, Object.fromEntries(ids.value.filter((x) => x in gitt).map((x) => [x, gitt[x] - (for_[x] || 0)])));
      setState({ result: { ...r, merges, sim, gained: gitt }, points, stats: { ...st.value.stats, [st.value.game]: { n: s.n, sum: s.sum + sim - r.sim } } });
    }
    const farthest = computed(() => {
      if (motor.value !== 'kart' || st.value.phase !== 'formreveal' || !st.value.result) return null;
      const v = Object.values(st.value.result.answers), gap = (i) => -F.pairMean(v, (a, b) => -Math.round(Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1])));
      return task.value.items.map((_, i) => i).reduce((m, i) => (gap(i) > gap(m) ? i : m), 0);
    });
    const spot = ref(null);

    /* ---------- Samme hjerne ---------- */
    const hjerne = computed(() => (game.value && game.value.hjerne && ['hjerne', 'hjerneferdig'].includes(st.value.phase) ? st.value.hjerne : null));
    const hjerneOrd = (seat) => (hjerne.value ? H.les((((data.value && data.value.answers) || {})['r' + st.value.round] || {})[seat], hjerne.value) : null);
    const hjerneAllIn = computed(() => st.value.phase === 'hjerne' && !!hjerne.value && ids.value.length > 1 && ids.value.every((x) => hjerneOrd(x) !== null));
    const hjerneSist = computed(() => (hjerne.value && hjerne.value.historie.length ? hjerne.value.historie[hjerne.value.historie.length - 1] : null));
    const hjerneVerdict = computed(() => {
      const h = hjerne.value;
      if (!h || st.value.phase !== 'hjerneferdig') return null;
      const n = h.historie.length;
      return h.klart ? { title: 'Samme hjerne!', text: `«${h.fasit}» på ${n} forsøk.`, agree: true } : { title: 'Ikke samme hjerne i dag', text: `${n} forsøk, og fortsatt uenige.`, agree: false };
    });

    /* ---------- Midt imellom ---------- */
    const midt = computed(() => (game.value && game.value.midt && ['midt', 'midtferdig'].includes(st.value.phase) ? st.value.midt : null));
    const midtSvar = (seat) => (midt.value ? M.les((((data.value && data.value.answers) || {})['r' + st.value.round] || {})[seat], midt.value, seat) : null);
    const midtSvarer = computed(() => (midt.value ? M.svarer(midt.value, ids.value) : []));
    const midtAllIn = computed(() => st.value.phase === 'midt' && midtSvarer.value.length > 0 && midtSvarer.value.every((x) => midtSvar(x) !== null));
    const midtFasit = computed(() => (midt.value && st.value.phase === 'midtferdig' ? M.fasit(midt.value) : null));

    /* ---------- Draft og auksjon ---------- */
    const turn = computed(() => st.value.turn || null);
    const turnSeat = computed(() => (turn.value ? turn.value.seat : null));
    const isFree = computed(() => !!turn.value && turn.value.free);
    const canAct = computed(() => ['auction'].includes(st.value.phase) && !!turn.value && !!mySeat.value && T.canMove(turn.value, mySeat.value));
    const isOut = (seat) => !!turn.value && !T.isDone(turn.value) && !T.stillIn(turn.value).includes(seat);
    const teamOf = (seat) => (turn.value && turn.value.teams[seat] ? turn.value.teams[seat] : []).map((x) => ({ text: task.value.items[x.item], price: x.price }));
    const slotsLeft = (seat) => (turn.value ? [...Array(Math.max(0, turn.value.per - teamOf(seat).length)).keys()] : []);
    const bidMin = computed(() => (turn.value && turn.value.high ? turn.value.high.amount : 0) + 1);
    const bidMax = computed(() => (turn.value && mySeat.value && turn.value.money && turn.value.money[mySeat.value] !== undefined ? T.maxBid(turn.value, mySeat.value) : 0));
    const bid = ref(1);
    watch(() => [turn.value && turn.value.turn, bidMin.value, st.value.round, mySeat.value].join(), () => { bid.value = bidMin.value; }, { immediate: true });

    /* ---------- Klar og stemming ---------- */
    const answersIn = (round) => ((data.value && data.value.answers) || {})['r' + round] || {};
    const canReady = computed(() => ['menu', 'score', ...FERDIG].includes(st.value.phase));
    const isReady = (seat) => canReady.value && answersIn(st.value.round + 1)[seat] === 'klar';
    const readyCount = computed(() => players.value.filter((x) => isReady(x.seat)).length);
    const allReady = computed(() => canReady.value && full.value && readyCount.value === players.value.length);
    const voteOf = (seat) => {
      const v = st.value.phase === 'vote' ? answersIn(st.value.round)[seat] : undefined;
      return v === 'mix' || GAME[v] ? v : undefined;
    };
    const votersFor = (id) => players.value.filter((x) => voteOf(x.seat) === id);
    const voteCount = computed(() => players.value.filter((x) => voteOf(x.seat)).length);
    const allVoted = computed(() => st.value.phase === 'vote' && full.value && voteCount.value === players.value.length);
    /** Valgene med flest stemmer. Flere ved uavgjort. */
    const leaders = computed(() => {
      const all = ['mix', ...GAMES.map((g) => g.id)].map((id) => ({ id, n: votersFor(id).length }));
      const most = Math.max(...all.map((x) => x.n));
      return most ? all.filter((x) => x.n === most).map((x) => x.id) : [];
    });

    const duelSide = computed(() => (st.value.duel && st.value.duel.side === 'mot' ? 'mot' : 'for'));
    const secondsLeft = computed(() => (st.value.duel && st.value.duel.end ? Math.max(0, Math.min(SECONDS, Math.ceil((st.value.duel.end - now.value) / 1000))) : SECONDS));

    const menu = computed(() => GAMES);
    const total = computed(() => {
      let n = 0, agree = 0;
      for (const g of GAMES) if (erValg(g) && st.value.stats[g.id]) { n += st.value.stats[g.id].n; agree += st.value.stats[g.id].agree; }
      return { n, agree, pct: n ? Math.round(100 * agree / n) : null };
    });
    const perGame = computed(() => GAMES.filter((g) => erValg(g) && st.value.stats[g.id]).map((g) => {
      const s = st.value.stats[g.id];
      return { id: g.id, navn: g.navn, n: s.n, agree: s.agree, pct: Math.round(100 * s.agree / s.n) };
    }));
    const ranked = computed(() => {
      let n = 0, sum = 0;
      for (const g of GAMES) if (g.rang && st.value.stats[g.id]) { n += st.value.stats[g.id].n; sum += st.value.stats[g.id].sum; }
      return { n, pct: n ? Math.round(sum / n) : null };
    });
    const likeness = computed(() => GAMES.filter((g) => ((g.motor && g.motor !== 'tegn') || g.hjerne || g.midt) && st.value.stats[g.id]).map((g) => ({ id: g.id, navn: g.navn, hva: g.hjerne ? 'klart' : g.motor === 'kjenner' || g.midt ? 'treff' : 'likhet', pct: Math.round(st.value.stats[g.id].sum / st.value.stats[g.id].n) })));
    const hasPoints = computed(() => Object.keys(st.value.points).length > 0);
    const pointSum = (seat) => Object.values(st.value.points).reduce((t, p) => t + (p[seat] || 0), 0);
    const home = computed(() => menu.value.find((g) => g.id === st.value.home) || null);
    /** Stillingen i spillet dere er inne i, i én setning. */
    const homeScore = computed(() => {
      const g = home.value, s = g && st.value.stats[g.id];
      if (!s) return '';
      const p = st.value.points[g.id], pts = p ? ` Poeng: ${players.value.map((x) => `${x.name} ${p[x.seat] || 0}`).join(', ')}.` : '';
      if (g.hjerne) return `Samme ord ${Math.round(s.sum / 100)} av ${s.n} ganger.`;
      if (g.motor === 'kjenner' || g.midt) return `${Math.round(s.sum / s.n)} % treff over ${s.n} ${s.n === 1 ? 'runde' : 'runder'}.${pts}`;
      if (g.duell || g.tur || g.motor === 'tegn') return `${s.n} ${s.n === 1 ? 'runde' : 'runder'} spilt.${pts}`;
      if (g.rang || g.motor) return `Dere er ${Math.round(s.sum / s.n)} % like over ${s.n} ${s.n === 1 ? 'runde' : 'runder'}.${pts}`;
      return `Enige ${s.agree} av ${s.n} ganger.`;
    });
    /** Adressen til et spill, eller til oversikten. */
    const jul = computed(() => (screen.value === 'start' ? JULSIDE : !!st.value.jul));
    watch(jul, (on) => document.documentElement.classList.toggle('jul', on), { immediate: true });
    const pageUrl = (path) => new URL(path || (jul.value ? 'jul/' : ''), BASE).href + (EMU ? '?emu' : '');
    // Kom hit via QR-koden: vis bare skjemaet.
    const invited = !!S.cleanCode(params.get('rom'));
    const preset = PRESET ? GAME[PRESET] : null;
    watch(() => (game.value || home.value || preset || {}).navn, (navn) => { document.title = navn || 'Spillkveld'; }, { immediate: true });
    /** Sekunder til klokka i Forsvareren starter. */
    const prepLeft = computed(() => (st.value.duel && st.value.duel.end ? Math.max(0, Math.ceil((st.value.duel.end - SECONDS * 1000 - now.value) / 1000)) : 0));
    const soldLeft = computed(() => (st.value.turn && st.value.turn.until ? Math.max(0, Math.ceil((st.value.turn.until - now.value) / 1000)) : null));
    const duels = computed(() => (st.value.stats.forsvarer || { n: 0 }).n);

    const verdict = computed(() => {
      const r = st.value.result;
      if (!r || st.value.phase !== 'reveal') return null;
      const all = Object.values(r.answers);
      const tally = options.value.map((o) => ({ text: o.text, n: all.filter((x) => x === o.id).length })).filter((o) => o.n).sort((x, y) => y.n - x.n);
      const count = tally.map((o) => `${o.text}: ${o.n}`).join(', ');
      if (st.value.duel) {
        const won = r.won !== undefined ? r.won : all[0] === '0', one = all.length === 1;
        return { title: won ? `${nameOf(st.value.duel.seat)} overbeviste` : 'Ikke overbevist', text: won ? `${F.FULL} poeng til forsvareren.${one ? '' : ` ${count}.`}` : one ? `${nameOf(Object.keys(r.answers)[0])} lot seg ikke rikke.` : `${count}.`, agree: won };
      }
      const many = all.length > 2;
      if (game.value && game.value.id === 'dom') {
        if (r.agree) return { title: `Dom: ${tally[0].text.toLowerCase()}`, text: 'Dommen er enstemmig.', agree: true };
        if (many && tally[0].n > tally[1].n) return { title: `Dom: ${tally[0].text.toLowerCase()}`, text: `${tally[0].n} mot ${tally[1].n}. Mindretallet kan anke.`, agree: false };
        return { title: 'Dommerne er uenige', text: 'Saken må opp til muntlig behandling. Nå.', agree: false };
      }
      return r.agree ? { title: 'Enige', text: 'Er dere helt sikre på hvorfor?', agree: true } : { title: 'Uenige', text: many ? `${count}.` : 'Forklar dere.', agree: false };
    });

    /** Resultatet av runden, likt for alle spillene: { title, text, agree, apart }. agree gir grønn flate og konfetti. */
    const dommen = computed(() => {
      if (verdict.value) return { ...verdict.value, apart: !verdict.value.agree };
      const p = midtFasit.value && midtFasit.value.pct;
      if (midtFasit.value) return { title: `${p} % treff`, text: p >= 90 ? 'Dere leser hverandres tanker.' : p >= 60 ? 'Nesten på linje.' : 'Forklar hintet.', agree: p >= 90, apart: p < 40 };
      return formVerdict.value || hjerneVerdict.value;
    });

    /* ---------- Tilkobling ---------- */
    async function busy(text, fn) {
      error.value = '';
      busyText.value = text;
      const before = screen.value;
      screen.value = 'busy';
      try { await fn(); } catch (e) { error.value = e.message || String(e); screen.value = before === 'busy' ? 'start' : before; }
    }
    function follow(c, role) {
      if (unwatch) unwatch();
      code.value = c;
      save(SESSION, { code: c, role });
      let seen = false;
      return new Promise((resolve) => {
        unwatch = S.watchRoom(c, (val) => {
          const has = val && (role === 'host' ? val.host === uid.value : S.seatsIn(c).some((s) => val.players && val.players[s] && val.players[s].uid === uid.value));
          if (!has) {
            leave();
            const norm = (x) => String(x || '').trim().toLowerCase();
            const overtatt = role !== 'host' && val && Object.values(val.players || {}).some((p) => p && norm(p.name) === norm(name.value) && p.uid !== uid.value);
            error.value = !val && !S.isLocked(c) ? 'Rommet er avsluttet.' : overtatt ? 'Plassen din ble overtatt av en annen enhet med samme navn.' : 'Denne enheten har ikke lenger en plass i rommet.';
            resolve(false);
            return;
          }
          data.value = val;
          if (!seen) { seen = true; screen.value = role; resolve(true); }
        });
      });
    }
    function leave() {
      save(OLD_SESSION, null);
      if (unwatch) unwatch();
      unwatch = null;
      save(SESSION, null);
      data.value = null;
      code.value = '';
      screen.value = 'start';
    }
    const createRoom = () => busy('Lager rom', async () => {
      uid.value = await S.connect();
      await follow(await S.createRoom(freshState(PRESET)), 'host');
    });
    function openLocked() {
      const c = S.cleanCode(pin.value);
      if (!S.isLocked(c)) { error.value = 'Det faste rommet har koden 1210.'; return; }
      return busy('Åpner rommet', async () => {
        uid.value = await S.connect();
        await S.openLocked(c, freshState(PRESET));
        if (await follow(c, 'host')) goPreset();
      });
    }
    function join() {
      const c = S.cleanCode(joinCode.value);
      const n = name.value.trim().slice(0, 20);
      if (!S.validCode(c)) { error.value = 'Koden er fire tegn. Den står på TV-en.'; return; }
      if (!n) { error.value = 'Skriv navnet ditt.'; return; }
      return busy('Kobler til', async () => {
        uid.value = await S.connect();
        await S.takeSeat(c, n, params.get('plass'), askOvertake);
        save(NAME, n);
        await follow(c, 'player');
      });
    }
    /** Ny innlasting: fortsett i samme rom. */
    function resume() {
      const s = load(SESSION) || load(OLD_SESSION);
      if (!s || !S.validCode(s.code) || (joinCode.value && joinCode.value !== s.code)) return;
      return busy('Kobler til igjen', async () => {
        uid.value = await S.connect();
        if (await follow(s.code, s.role) && s.role === 'host') goPreset();
      });
    }

    /** Kom hit fra rommet på forsiden: TV-en lager rommet med samme kode, mobilene blir med med navnet sitt. */
    function autoStart() {
      const c = joinCode.value;
      if (!c) return;
      const old = load(SESSION);
      if (old && old.code === c) return;
      if (params.get('vert')) {
        if (S.isLocked(c)) { pin.value = c; return openLocked(); }
        return busy('Lager rom', async () => {
          uid.value = await S.connect();
          const made = await S.createRoom(freshState(PRESET), c);
          if (await follow(made, 'host')) goPreset();
        });
      }
      const n = (params.get('navn') || '').trim().slice(0, 20);
      if (n) {
        name.value = n;
        let tries = 0;
        const retry = async () => { await join(); if (screen.value === 'start' && tries++ < 8) setTimeout(retry, 1500); };
        return retry();
      }
    }
    /** Åpnet TV-en siden til ett spill, går rommet dit. En runde som er i gang, får fortsette. */
    function goPreset() {
      if (!PRESET && st.value.jul !== JULSIDE) setState({ jul: JULSIDE });
      if (PRESET && st.value.phase === 'menu' && st.value.home !== PRESET) setState({ home: PRESET });
    }

    /* ---------- Verten ---------- */
    function setState(patch) {
      const next = { ...st.value, ...patch };
      data.value = { ...data.value, state: JSON.stringify(next) };
      return S.writeState(code.value, next).catch((e) => { error.value = e.message; });
    }
    /* ---------- Trekk ---------- */
    const liste = (gren, spill) => { const v = parse(((data.value && data.value[gren]) || {})[spill]); return Array.isArray(v) ? v : []; };
    const pakkeFiler = {};
    /** Innholdsfilen til et spill, lastet første gang den trengs. Uten nett brukes resten av innholdet. */
    async function pakkeFil(spill) {
      const navn = K.pakkeNavn(spill);
      if (!navn) return [];
      if (!pakkeFiler[navn]) { try { const r = await fetch(new URL(`felles/pakker/${navn}.json`, BASE)); if (!r.ok) throw new Error(); pakkeFiler[navn] = await r.json(); } catch (e) { return []; } }
      return pakkeFiler[navn];
    }
    /** Trekker en oppgave og lagrer hva som er brukt. Oppgavene for par kommer bare når det er to i rommet. Gamle rom hadde brukte id-er i state. */
    async function trekkOppgave(spill) {
      const gamle = st.value.used.filter((u) => TASK[u] && TASK[u].spill === spill), alle = [...new Set([...gamle, ...liste('brukt', spill)])];
      // Jul og vanlig deler listen over brukte, men hver av dem begynner på nytt for seg.
      const jul = st.value.jul, brukt = alle.filter((id) => K.erJul(id) === jul), andre = alle.filter((id) => K.erJul(id) !== jul);
      const r = K.trekk(jul ? K.juleutvalg(spill) : K.utvalg(spill, await pakkeFil(spill), players.value.length === 2), brukt, liste('sperret', spill));
      if (!r) return null;
      await S.writeUsed(code.value, spill, [...andre, ...r.brukt].slice(-1500));
      return { oppgave: r.oppgave, used: st.value.used.filter((u) => !gamle.includes(u)) };
    }
    /** Starter en runde med en oppgave. Samme for innebygde og egne. */
    async function startRunde(oppgave, mode, more = {}) {
      const g = GAME[oppgave.spill];
      const newRank = g.rang ? { step: g.id === 'ranking' ? 'full' : 'blind', order: R.shuffled(), lists: null, sims: [], fight: null, end: null, swaps: null, moved: null, done: [] } : null;
      const newTurn = g.tur ? T.newGame(players.value.map((x) => x.seat)) : null;
      const duel = g.duell ? { seat: pick(players.value).seat, side: pick(['for', 'mot']), end: Date.now() + (WAIT.prep + SECONDS) * 1000 } : null;
      const giver = g.midt ? M.nesteGiver(players.value.map((x) => x.seat), st.value.midtGiver) : null;
      const tegn = g.motor === 'tegn' ? { end: Date.now() + WAIT.draw * 1000, grupper: D.grupper(players.value.map((x) => x.seat)) } : null;
      await S.clearAnswers(code.value).catch(() => {});
      if (st.value.tegn) await S.clearDrawings(code.value).catch(() => {});
      await setState({ phase: g.hjerne ? 'hjerne' : g.midt ? 'midt' : newTurn ? 'auction' : g.motor ? 'form' : newRank ? 'rank' : duel ? 'argue' : 'ask', mode, game: g.id, task: oppgave, gjetting: null, fkart: null, duel, rank: newRank, turn: newTurn, hjerne: g.hjerne ? H.ny(oppgave.innhold.items) : null, tegn, midt: g.midt ? M.ny(giver) : null, midtGiver: giver || st.value.midtGiver, result: null, av: null, seats: players.value.map((x) => x.seat), round: st.value.round + 1, ...more });
    }
    let trekker = false;
    /** Ny oppgave. mode er et spill, 'mix' for et tilfeldig spill, eller 'egen'. */
    async function nextTask(mode) {
      if (trekker) return;
      trekker = true;
      try {
        if (mode === 'egen') return await egenVidere();
        const spill = mode === 'mix' ? pick(GAMES.filter((g) => !g.egen)).id : mode;
        const r = await trekkOppgave(spill);
        if (r) await startRunde(r.oppgave, mode, { used: r.used });
        else { error.value = 'Alle oppgavene i dette spillet er stemt ned.'; await toMenu(); }
      } finally { trekker = false; }
    }
    /** Et spill kan ikke velges før alle er klare. */
    const play = (mode) => { if (full.value && (st.value.phase === 'vote' || allReady.value)) nextTask(mode); };
    async function toVote() {
      await S.clearAnswers(code.value).catch(() => {});
      await setState({ phase: 'vote', home: null, mode: null, game: null, task: null, duel: null, rank: null, turn: null, result: null, seats: null, round: st.value.round + 2 });
    }
    const next = () => (st.value.mode === 'egen' ? egenNeste(true) : nextTask(st.value.mode || 'mix'));
    const judge = () => { if (st.value.phase === 'argue') setState({ phase: 'ask' }); };
    /** Poengene ligger per spill. */
    function addPointsTo(s, gained) {
      const next = { ...(s.points[s.game] || {}) };
      for (const x of ids.value) next[x] = (next[x] || 0) + (gained[x] || 0);
      return { ...s.points, [s.game]: next };
    }
    /** Poeng til alle som er med, like mye til hver (samarbeid). */
    const allePoeng = (s, n) => (n > 0 ? addPointsTo(s, Object.fromEntries(ids.value.map((x) => [x, n]))) : s.points);
    /** Rangering: poeng etter hvor nær listen din er snittet (0–4). Lager dere en felles liste, gjelder den i stedet. */
    function rankPoeng(s, k, gained) {
      const diff = Object.fromEntries(ids.value.map((x) => [x, gained[x] - ((k.gitt || {})[x] || 0)]));
      k.gitt = gained;
      return addPointsTo(s, diff);
    }
    const nearSnitt = (lists) => Object.fromEntries(ids.value.map((x) => [x, R.nearAverage(lists[x], ids.value.map((y) => lists[y]))]));
    /** Felles liste: alle flytter på den samme listen fra mobilen til alle er enige. Poeng etter hvor nær egen liste var. */
    let cmdSeat = null;
    function fellesStart() {
      const r = st.value.rank;
      if (st.value.phase !== 'lists' || !r || r.felles || ids.value.length < 2) return;
      setState({ rank: { ...r, felles: { order: R.consensus(ids.value.map((x) => r.lists[x])), klar: [], ferdig: false } } });
    }
    function fellesFlytt(arg) {
      const r = st.value.rank, f = r && r.felles, [from, to] = String(arg).split('-').map(Number);
      if (!f || f.ferdig || !Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= f.order.length || to >= f.order.length) return;
      const o = f.order.slice();
      o.splice(to, 0, o.splice(from, 1)[0]);
      setState({ rank: { ...r, felles: { ...f, order: o, klar: [] } } });
    }
    function fellesEnig() {
      const s = st.value, r = s.rank, f = r && r.felles, seat = cmdSeat;
      if (!f || f.ferdig || !seat) return;
      const klar = f.klar.includes(seat) ? f.klar.filter((x) => x !== seat) : [...f.klar, seat];
      if (!ids.value.every((x) => klar.includes(x))) return setState({ rank: { ...r, felles: { ...f, klar } } });
      const gained = Object.fromEntries(ids.value.map((x) => [x, Math.round(R.similarity(r.lists[x], f.order) / 25)]));
      const k = { ...r, felles: { ...f, klar, ferdig: true, gained } };
      const points = rankPoeng(s, k, gained);
      setState({ rank: k, points });
    }
    /** Valgspillene: to poeng til dem som er i flertall (mindre enn full pott, for det er lett å havne der). Står det likt, eller er alle alene, får ingen. */
    function flertall(a) {
      const all = Object.values(a), n = (v) => all.filter((x) => x === v).length, max = Math.max(...all.map(n));
      const topp = new Set(all.filter((v) => n(v) === max));
      return Object.fromEntries(Object.entries(a).map(([seat, v]) => [seat, max > 1 && topp.size === 1 && topp.has(v) ? 2 : 0]));
    }
    function reveal() {
      if (st.value.phase !== 'ask' || !allIn.value) return;
      const s = st.value, a = { ...answers.value };
      for (const k of Object.keys(a)) if (!voters.value.includes(k)) delete a[k];
      const all = Object.values(a), agree = s.duel ? null : all.every((x) => x === all[0]);
      const won = s.duel ? all.filter((x) => x === '0').length > all.length / 2 : undefined;
      const old = s.stats[s.game] || { n: 0, agree: 0 };
      const stats = { ...s.stats, [s.game]: { n: old.n + 1, agree: old.agree + (agree ? 1 : 0) } };
      const points = won ? addPointsTo(s, { [s.duel.seat]: F.FULL }) : s.duel ? s.points : addPointsTo(s, flertall(a));
      setState({ phase: 'reveal', av: avNaa(), result: won === undefined ? { answers: a, agree } : { answers: a, agree, won }, stats, points });
    }
    const toMenu = () => {
      const e = st.value.egen;
      // En runde i egen modus som ikke ble ferdig, kommer igjen når dere fortsetter.
      const tilbake = st.value.mode === 'egen' && playing.value && e && e.pos ? { egen: { ...e, pos: e.pos - 1, brukt: e.rekke[e.pos - 1] === 'm' ? { ...e.brukt, m: e.brukt.m - 1 } : { ...e.brukt, o: e.brukt.o - 1 }, ubrukt: e.ubrukt + 1 } } : {};
      return setState({ ...tilbake, av: null, phase: 'menu', round: st.value.round + 1, mode: null, game: null, task: null, duel: null, rank: null, turn: null, result: null, seats: null });
    };
    const openGame = (id) => setState({ home: id });
    const toHub = () => setState({ phase: 'menu', home: null });
    const toScore = () => setState({ phase: 'score', round: st.value.round + 1, game: null, task: null, duel: null, rank: null, turn: null, result: null });
    /** Midt imellom, se M.gjettepoeng. Den som ga hintet, se M.giverpoeng. */
    function midtPoeng(s, m) {
      const gained = Object.fromEntries(ids.value.map((x) => [x, 0]));
      M.fasit(m).rader.forEach((r) => {
        M.gjettepoeng(r.mal, r.gjett).forEach((p, i) => { const g = r.gjett[i]; gained[g.seat] = (gained[g.seat] || 0) + p; });
        gained[r.seat] = (gained[r.seat] || 0) + M.giverpoeng(r.mal, r.gjett);
      });
      return addPointsTo(s, gained);
    }
    /** Alle har gitt hint, eller gjettet, i Midt imellom. */
    function midtNeste() {
      if (!midtAllIn.value) return;
      const s = st.value, m = M.neste(midt.value, Object.fromEntries(midtSvarer.value.map((x) => [x, midtSvar(x)]))), old = s.stats[s.game] || { n: 0, sum: 0 };
      return setState(m.steg === 'ferdig' ? { midt: m, phase: 'midtferdig', points: midtPoeng(s, m), stats: { ...s.stats, [s.game]: { n: old.n + 1, sum: old.sum + M.fasit(m).pct } } } : { midt: m });
    }
    /** Alle har svart på dette forsøket i Samme hjerne. */
    let slarOpp = false;
    async function hjerneNeste() {
      if (slarOpp || !hjerneAllIn.value) return;
      slarOpp = true;
      const forsok = () => `${st.value.phase}|${st.value.round}|${hjerne.value && hjerne.value.steg}`, for_ = forsok();
      const svar = Object.fromEntries(ids.value.map((x) => [x, hjerneOrd(x)]));
      // Ordboka spørres om bøyninger. Testene går uten nett, og da må ordene være like.
      const nokkel = await O.nokler(Object.values(svar), EMU ? async () => null : O.slaOpp);
      slarOpp = false;
      // Noen kan ha byttet oppgave eller gått ut mens vi ventet.
      if (forsok() !== for_) return;
      const h = H.neste(hjerne.value, svar, Math.random, nokkel);
      // Skriver noen likt uten at alle gjør det, får de ett poeng hver.
      if (!h.klart) setState({ points: addPointsTo(st.value, H.like(svar, nokkel)) });
      return setHjerne(h);
    }
    function setHjerne(h) {
      const s = st.value, old = s.stats[s.game] || { n: 0, sum: 0 };
      // Var runden alt talt som ikke klart, rettes tellingen.
      const n = s.phase === 'hjerneferdig' ? 0 : 1;
      return setState(h.ferdig ? { hjerne: h, phase: 'hjerneferdig', points: n ? allePoeng(s, h.klart ? F.FULL : 1) : h.klart ? allePoeng(s, F.FULL - 1) : s.points, stats: { ...s.stats, [s.game]: { n: old.n + n, sum: old.sum + (h.klart ? 100 : 0) } } } : { hjerne: h });
    }
    function showForm(slutt) {
      if (motor.value === 'tegn') {
        if (!formAllIn.value && slutt !== true) return;
        const s = st.value, n = (s.stats[s.game] || { n: 0 }).n + 1;
        return setState({ phase: 'formreveal', result: { answers: {}, sim: 100 }, points: allePoeng(s, F.FULL), stats: { ...s.stats, [s.game]: { n } } });
      }
      if (!formAllIn.value) return;
      const s = st.value, svar = Object.fromEntries(ids.value.map((x) => [x, formAnswer(x)]));
      // To spillere: gjett hva den andre svarte, eller (på kartet) bli enige om ett felles kart. Kan slås av i menyen.
      if (ids.value.length === 2 && s.par !== false && !s.gjetting && !s.fkart && GJETT.includes(motor.value)) {
        return nyForm({ gjetting: { own: svar } });
      }
      if (ids.value.length === 2 && s.par !== false && !s.gjetting && !s.fkart && motor.value === 'kart') {
        const pos = svar[ids.value[0]].map((p, i) => [Math.round((p[0] + svar[ids.value[1]][i][0]) / 2), Math.round((p[1] + svar[ids.value[1]][i][1]) / 2)]);
        return nyForm({ fkart: { own: svar, pos, klar: [], ferdig: false } });
      }
      return visForm(s, s.gjetting ? s.gjetting.own : svar, s.gjetting ? svar : null, null);
    }
    /** Ny innsamling i samme spill: svarene fra før ligger i staten, og mobilene svarer på nytt. */
    async function nyForm(patch) {
      await S.clearAnswers(code.value).catch(() => {});
      return setState({ phase: 'form', round: st.value.round + 1, ...patch });
    }
    /** Kartet: alle flytter på det samme kartet til begge er enige. Poeng etter hvor nær eget kart var. */
    function fkartFlytt(i, xy) {
      const f = st.value.fkart, [x, y] = String(xy).split('-').map(Number);
      i = Number(i);
      if (!f || f.ferdig || !(i >= 0 && i < f.pos.length) || !(x >= 0 && x <= 100 && y >= 0 && y <= 100)) return;
      setState({ fkart: { ...f, pos: f.pos.map((p, k) => (k === i ? [x, y] : p)), klar: [] } });
    }
    function fkartEnig() {
      const s = st.value, f = s.fkart, seat = cmdSeat;
      if (!f || f.ferdig || !seat) return;
      const klar = f.klar.includes(seat) ? f.klar.filter((x) => x !== seat) : [...f.klar, seat];
      if (!ids.value.every((x) => klar.includes(x))) return setState({ fkart: { ...f, klar } });
      return visForm(s, f.own, null, f.pos);
    }
    function visForm(s, ans, guess, felles) {
      const treff = motor.value === 'kjenner' ? F.treff(ans) : null, talt = treff ? Object.values(treff).filter((x) => x !== null) : [];
      const sim = treff ? (talt.length ? Math.round(100 * talt.filter(Boolean).length / talt.length) : 0) : F.pairMean(Object.values(ans), (x, y) => F.similarity(motor.value, x, y));
      // Med to gjettes den andres tall, med flere snittet av de andre.
      const meanOfOthers = (seat) => { const o = ids.value.filter((x) => x !== seat).map((x) => ans[x].own); return o.reduce((t, x) => t + x, 0) / o.length; };
      const old = s.stats[s.game] || { n: 0, sum: 0 };
      // Fra tre spillere gir lik tanke poeng for seg selv: poeng etter hvor like du var de andre (0–4).
      const nearOthers = (x) => F.simPoeng(motor.value, ids.value.filter((y) => y !== x).reduce((t, y) => t + F.similarity(motor.value, ans[x], ans[y]), 0) / (ids.value.length - 1));
      const alone = !treff && motor.value !== 'skala' && motor.value !== 'tegn' && ids.value.length >= 3 ? Object.fromEntries(ids.value.map((x) => [x, nearOthers(x)])) : null;
      const motPar = guess ? Object.fromEntries(ids.value.map((x) => [x, F.simPoeng(motor.value, F.similarity(motor.value, guess[x], ans[other(x)]))])) : felles ? Object.fromEntries(ids.value.map((x) => [x, F.simPoeng('kart', F.similarity('kart', ans[x], felles))])) : null;
      const gained = motPar ? motPar : motor.value === 'skala' ? Object.fromEntries(ids.value.map((x) => [x, F.guessPoints(ans[x].guess, meanOfOthers(x))])) : treff ? Object.fromEntries(ids.value.map((x) => [x, treff[x] ? F.FULL : 0])) : motor.value === 'liste' ? F.listePoeng(ans, []) : alone;
      setState({
        phase: 'formreveal', av: avNaa(), result: { answers: ans, sim, gained, guesses: guess || null, felles: felles || null },
        stats: { ...s.stats, [s.game]: { n: old.n + 1, sum: old.sum + sim } },
        points: gained ? addPointsTo(s, gained) : allePoeng(s, motor.value === 'hundre' || motor.value === 'kart' ? F.simPoeng(motor.value, sim) : Math.max(1, Math.round(sim / 25)))
      });
    }
    /** Alle har rangert, byttet eller rangert på nytt: regn ut og vis listene. */
    function showLists() {
      if (!rankAllIn.value) return;
      const s = st.value, k = { ...s.rank, swaps: null, moved: null, fight: null, end: null };
      const ans = Object.fromEntries(ids.value.map((x) => [x, rankAnswer(x)]));
      const each = (fn) => Object.fromEntries(ids.value.map((x) => [x, fn(x)]));
      const likeness = () => F.pairMean(ids.value.map((x) => k.lists[x]), R.similarity);
      const first = k.step === 'blind' || k.step === 'full';
      if (k.step === 'blind') k.lists = each((x) => R.toList(k.order, ans[x]));
      else if (k.step === 'full') k.lists = ans;
      else if (k.step === 'swap') {
        const old = k.lists, apply = (list, y) => R.move(list, list.indexOf(y.item), y.to);
        k.lists = each((x) => apply(old[x], ans[other(x)]));
        k.swaps = each((x) => ans[other(x)]);
      } else {
        k.moved = each((x) => R.distance(k.lists[x], ans[x]));
        k.lists = ans;
      }
      const simNow = likeness();
      let stats = s.stats;
      if (first) {
        const old = s.stats[s.game] || { n: 0, sum: 0 };
        stats = { ...s.stats, [s.game]: { n: old.n + 1, sum: old.sum + simNow } };
      }
      if (k.step === 'swap' || k.step === 'again') k.done = [...k.done, k.step];
      k.sims = [...k.sims, simNow];
      // Felles liste som alt er enig, står. Ellers følger poengene de nyeste listene.
      const points = k.felles && k.felles.ferdig ? s.points : rankPoeng(s, k, nearSnitt(k.lists));
      setState({ phase: 'lists', rank: k, stats, points });
    }
    /** Ett bytte eller Ny sjanse: mobilene svarer på nytt, i en ny runde. */
    async function twist(step) {
      await S.clearAnswers(code.value).catch(() => {});
      setState({ phase: 'rank', round: st.value.round + 1, rank: { ...st.value.rank, step, fight: null, end: null, swaps: null, moved: null } });
    }
    function fight() {
      const { lists } = st.value.rank;
      setState({ rank: { ...st.value.rank, fight: R.biggestFight(ids.value.map((x) => lists[x])).item, end: Date.now() + FIGHT_SECONDS * 1000, swaps: null, moved: null } });
    }
    const endFight = () => setState({ rank: { ...st.value.rank, fight: null, end: null } });
    const cancelTwist = () => setState({ phase: 'lists' });
    /** Knapper som ikke kan angres, må trykkes to ganger. */
    function confirm(key, fn) {
      if (confirming.value !== key) { confirming.value = key; setTimeout(() => { if (confirming.value === key) confirming.value = ''; }, 3000); return; }
      confirming.value = '';
      return Promise.resolve(fn()).catch((e) => { error.value = e.message; });
    }
    async function free(seat) {
      await S.freeSeat(code.value, seat);
      // I et vanlig rom er den neste på plassen en ny spiller. I det faste rommet er det samme person på ny mobil.
      if (!locked.value) await setState({ points: Object.fromEntries(Object.entries(st.value.points).map(([g, p]) => [g, { ...p, [seat]: 0 }])) });
    }
    const freeTv = () => confirm('tv', () => { menuOpen.value = false; return S.freeHost(code.value); });
    async function endRoom() {
      const c = code.value, keep = locked.value;
      if (!keep) await S.clearOwn(c).catch(() => {});
      leave();
      if (!keep) await S.deleteRoom(c);
    }
    /** Gå ut på mobilen. I et vanlig rom blir plassen ledig, i det faste rommet beholdes den. */
    const goOut = () => (locked.value ? leave() : confirm('out', async () => {
      const c = code.value, seat = mySeat.value;
      leave();
      if (seat) await S.freeSeat(c, seat);
    }));
    const resetScore = () => setState({ stats: {}, points: {} });

    /* ---------- Egen modus ---------- */
    const egen = computed(() => st.value.egen || null);
    const egne = ref({}); // det som er skrevet (bare TV-en kan lese alt)
    let stoppEgne = null, pakkeInnhold = {};
    watch(() => (screen.value === 'host' && egen.value ? code.value : ''), (c) => {
      if (stoppEgne) stoppEgne();
      stoppEgne = c ? S.watchOwn(c, (v) => { egne.value = v; }) : null;
      if (!c) egne.value = {};
    }, { immediate: true });
    const pott = computed(() => parse(egne.value.pott));
    /** Start, eller fortsett der dere slapp. */
    async function egenVidere() {
      const e = egen.value, base = { mode: 'egen', game: null, task: null, duel: null, rank: null, turn: null, result: null, av: null, home: null, round: st.value.round + 1 };
      await S.clearAnswers(code.value).catch(() => {});
      if (e && e.steg === 'spill') return egenNeste(false);
      if (e && e.steg === 'skriv') return setState({ ...base, phase: 'egenskriv', seats: e.plasser });
      if (e && e.steg === 'ferdig') return setState({ ...base, phase: 'egenferdig' });
      await S.clearOwn(code.value).catch(() => {});
      pakkeInnhold = {};
      return setState({ ...base, phase: 'egenlengde', seats: null, egen: { steg: 'lengde', fra: [], feil: '' } });
    }
    /** Lengden er valgt: trekk Men-runder, regn ut hvor mye hver skriver, og del ut spill. */
    async function egenSkriv(lengde) {
      const e = egen.value, plasser = players.value.map((x) => x.seat), n = MEN !== null ? Math.min(MEN, E.LENGDE[lengde].men) : E.trekkMen(lengde);
      const pakker = await hentPakker(e.fra), sum = (k) => pakker.reduce((t, p) => t + p[k].length, 0);
      const krav = E.antall(lengde, n, plasser.length, { o: sum('o'), f: sum('f'), u: sum('u') });
      const ny = { ...e, steg: 'skriv', id: Date.now(), lengde, n, krav, plasser, del: E.delUt(plasser, krav.o), feil: '' };
      await S.clearAnswers(code.value).catch(() => {});
      if (!krav.o && !krav.f && !krav.u) { await setState({ egen: ny }); return egenLagPott(); }
      return setState({ phase: 'egenskriv', seats: plasser, round: st.value.round + 1, egen: ny });
    }
    /** Pakkene som er valgt. Det som er brukt eller stemt ned, hoppes over. */
    async function hentPakker(fra) {
      const out = [];
      for (const { kode } of fra) {
        if (!pakkeInnhold[kode]) { const p = await S.readPack(kode); if (p) pakkeInnhold[kode] = p.innhold; }
        const hopp = new Set([...liste('brukt', 'egen'), ...liste('sperret', 'egen')]), alle = new Set(liste('sperret', 'egen'));
        let p = pakkeInnhold[kode] && E.lesPakke(kode, pakkeInnhold[kode], hopp);
        if (p && !p.o.length && !p.f.length) p = E.lesPakke(kode, pakkeInnhold[kode], alle); // alt er brukt: begynn på nytt
        if (p) out.push(p);
      }
      return out;
    }
    async function brukPakke(raw) {
      const kode = E.rensKode(raw), e = egen.value;
      if (!E.gyldigKode(kode)) return setState({ egen: { ...e, feil: 'Pakkekoden er ti bokstaver.' } });
      if (e.fra.some((x) => x.kode === kode)) return;
      const p = await S.readPack(kode), les = p && E.lesPakke(kode, p.innhold);
      if (!les || !(les.o.length + les.f.length)) return setState({ egen: { ...e, feil: 'Fant ikke pakken. Sjekk koden.' } });
      pakkeInnhold[kode] = p.innhold;
      return setState({ egen: { ...e, feil: '', fra: [...e.fra, { kode, navn: p.navn, antall: les.o.length + les.f.length + les.u.length }] }, pakker: husk(p.navn, kode) });
    }
    const husk = (navn, kode) => [{ navn, kode }, ...st.value.pakker.filter((x) => x.kode !== kode)].slice(0, 20);
    /** Hva hver spiller har sendt, og hva som må rettes. Den som sendte først, beholder teksten når to er like. */
    const innsendt = (seat) => { const v = parse(egne.value[seat]); return v && egen.value && v.id === egen.value.id ? { ...E.les(egne.value[seat]), at: v.at || 0 } : null; };
    let lager = false;
    async function sjekkInnsendt() {
      const e = egen.value;
      if (screen.value !== 'host' || st.value.phase !== 'egenskriv' || !e) return;
      const med = e.plasser.filter((s) => innsendt(s)).sort((a, b) => innsendt(a).at - innsendt(b).at || a.localeCompare(b));
      const retur = {}, ok = [];
      for (const s of med) { const feil = E.sjekk(innsendt(s), e.krav, ok.map(innsendt)); if (Object.keys(feil).length) retur[s] = { at: innsendt(s).at, feil }; else ok.push(s); }
      if (JSON.stringify(retur) !== JSON.stringify(e.retur || {}) || ok.join() !== (e.ok || []).join()) await setState({ egen: { ...e, retur, ok } });
      // De som har gått, ventes det ikke på, men det de sendte, blir med.
      if (ids.value.length && ids.value.every((s) => ok.includes(s)) && !lager) { lager = true; try { await egenLagPott(); } finally { lager = false; } }
    }
    watch(() => [screen.value, st.value.phase, ids.value.join(), JSON.stringify(egne.value)].join('|'), () => sjekkInnsendt());
    async function egenLagPott() {
      const e = egen.value, bidrag = {};
      for (const s of e.plasser || []) { const x = innsendt(s); if (x && !Object.keys(E.sjekk(x, e.krav)).length) bidrag[s] = { o: x.o.slice(0, e.krav.o), f: x.f.slice(0, e.krav.f), u: x.u.slice(0, e.krav.u) }; }
      const p = E.lagPott(bidrag, await hentPakker(e.fra), Math.random, String(e.id)), rekke = E.lagRekke(p, E.LENGDE[e.lengde].runder, e.n);
      await S.writePot(code.value, p);
      for (const s of e.plasser || []) S.freeOwn(code.value, s).catch(() => {});
      egne.value = { pott: JSON.stringify(p) };
      await setState({ egen: { ...e, steg: 'spill', rekke, pos: 0, brukt: { o: 0, m: 0 }, ubrukt: E.ubrukt(p, { o: 0, m: 0 }), del: null, retur: null, ok: null } });
      return egenNeste(false);
    }
    /** Neste runde i egen modus. hopp: oppgaven ble hoppet over. */
    async function egenNeste() {
      const e = egen.value;
      if (!e || e.steg !== 'spill') return;
      if (!pott.value) egne.value = { ...egne.value, pott: await S.readOwn(code.value, 'pott') };
      if (!pott.value || e.pos >= e.rekke.length) { await S.clearAnswers(code.value).catch(() => {}); return setState({ phase: 'egenferdig', mode: 'egen', game: null, task: null, duel: null, result: null, av: null, seats: null, round: st.value.round + 1, egen: { ...e, steg: 'ferdig' } }); }
      const x = E.oppgave(pott.value, e.rekke[e.pos], e.brukt);
      const ny = { ...e, pos: e.pos + 1, brukt: x.brukt, ubrukt: E.ubrukt(pott.value, x.brukt) };
      // Det som kommer fra en pakke, huskes som brukt.
      const fraPakke = (e.rekke[e.pos] === 'm' ? [pott.value.f[e.brukt.m], pott.value.u[e.brukt.m]] : [pott.value.o[e.brukt.o]]).map((y) => y.id).filter((id) => id.startsWith('k~'));
      if (fraPakke.length) await S.writeUsed(code.value, 'egen', [...liste('brukt', 'egen').filter((id) => !fraPakke.includes(id)), ...fraPakke].slice(-1500));
      return startRunde(x.oppgave, 'egen', { egen: ny, home: null });
    }
    /** Hvem som skrev oppgaven. Regnes ut av TV-en først når runden avsløres. */
    function avNaa() {
      const e = egen.value;
      if (st.value.mode !== 'egen' || !e || !pott.value) return null;
      const p = pott.value, m = st.value.task.spill === 'men';
      return (m ? [p.f[e.brukt.m - 1], p.u[e.brukt.m - 1]] : [p.o[e.brukt.o - 1]]).map((x) => (x && x.by) || '');
    }
    const avTekst = computed(() => {
      const a = st.value.av;
      if (!a) return '';
      const navn = (s) => (s ? nameOf(s) : 'en pakke');
      return a.length === 2 ? `Fordelen er fra ${navn(a[0])}, ulempen fra ${navn(a[1])}.` : `Skrevet av ${navn(a[0])}.`;
    });
    const egenFlere = () => {
      const e = egen.value, mer = E.flere(pott.value, e.brukt, 6);
      if (!mer.length) return;
      setState({ egen: { ...e, steg: 'spill', rekke: [...e.rekke.slice(0, e.pos), ...mer] } });
      return egenNeste();
    };
    async function egenSlutt() {
      await S.clearOwn(code.value).catch(() => {});
      egne.value = {};
      await setState({ egen: null });
      await toMenu();
    }
    async function lagrePakke(raw) {
      const navn = E.rens(raw).slice(0, E.MAKS.navn);
      if (!navn || !pott.value) return;
      for (let i = 0; i < 4; i++) {
        const kode = E.nyKode(crypto.getRandomValues(new Uint8Array(10)));
        if (await S.createPack(kode, navn, E.pakkeFra(pott.value))) return setState({ egen: { ...egen.value, lagret: { navn, kode } }, pakker: husk(navn, kode) });
      }
      error.value = 'Fikk ikke lagret pakken. Prøv igjen.';
    }
    const lengdeStemme = (seat) => { const v = st.value.phase === 'egenlengde' ? answersIn(st.value.round)[seat] : undefined; return E.LENGDE[v] ? v : undefined; };
    const alleLengde = computed(() => st.value.phase === 'egenlengde' && full.value && players.value.every((x) => lengdeStemme(x.seat)));
    let lengdeTimer = null;
    watch(() => [screen.value, st.value.phase, st.value.round, alleLengde.value, players.value.map((x) => lengdeStemme(x.seat)).join()].join('|'), () => {
      clearTimeout(lengdeTimer);
      if (screen.value === 'host' && alleLengde.value) lengdeTimer = setTimeout(() => egenSkriv(E.velgLengde(players.value.map((x) => lengdeStemme(x.seat)))), WAIT.vote);
    });
    /** Framdrift på TV-en: bare hvor mye som er skrevet. Mobilen sender tallet i svaret sitt. */
    const framdrift = (seat) => Math.min(kravSum.value, Number(answersIn(st.value.round)[seat]) || 0);
    const kravSum = computed(() => (egen.value && egen.value.krav ? egen.value.krav.o + egen.value.krav.f + egen.value.krav.u : 0));
    const erFerdig = (seat) => !!(egen.value && (egen.value.ok || []).includes(seat));

    // Mobilen: utkastet ligger lokalt til det sendes.
    const ark = ref(null);
    const arkNokkel = () => `spill-egen:${code.value}:${egen.value.id}`;
    watch(() => [screen.value, st.value.phase, egen.value && egen.value.id, mySeat.value].join('|'), () => {
      if (screen.value !== 'player' || st.value.phase !== 'egenskriv' || !egen.value || !egen.value.del || !mySeat.value || !egen.value.del[mySeat.value]) { ark.value = null; return; }
      const k = egen.value.krav, gammel = load(arkNokkel());
      ark.value = gammel ? { ...gammel, retur: gammel.retur || {} } : { o: egen.value.del[mySeat.value].map((s) => ({ s, t: '' })), f: Array(k.f).fill(''), u: Array(k.u).fill(''), sendt: false, at: 0, retur: {} };
    }, { immediate: true });
    const skrevet = computed(() => (ark.value ? [...ark.value.o.map((x) => x.t), ...ark.value.f, ...ark.value.u].filter((t) => E.rens(t)).length : 0));
    watch(ark, (v) => { if (v && egen.value) save(arkNokkel(), v); }, { deep: true });
    watch(skrevet, (n) => { if (ark.value && st.value.phase === 'egenskriv') S.writeAnswer(code.value, st.value.round, mySeat.value, String(n)).catch(() => {}); });
    const arkFeil = computed(() => (ark.value && egen.value && egen.value.krav ? E.sjekk(ark.value, egen.value.krav) : {}));
    /** Feilen ved et felt: fra mobilen selv, eller fra TV-en når teksten er lik en annens. */
    const feltFeil = (felt) => ({ lik: 'Noen har skrevet det samme. Finn på noe annet.', lang: 'For lang.', spill: 'Bytt spill.' }[(ark.value && ark.value.retur[felt]) || arkFeil.value[felt]] || '');
    const rettet = (felt) => { const { [felt]: _, ...rest } = ark.value.retur; ark.value.retur = rest; };
    const byttSpill = (i) => { ark.value.o[i].s = E.bytt(ark.value.o[i].s); };
    async function sendArk() {
      if (Object.keys(arkFeil.value).length || Object.keys(ark.value.retur).length) return;
      sending.value = true;
      const at = Date.now();
      try {
        await S.writeOwn(code.value, mySeat.value, JSON.stringify({ id: egen.value.id, at, o: ark.value.o.map((x) => ({ s: x.s, t: E.rens(x.t) })), f: ark.value.f.map(E.rens), u: ark.value.u.map(E.rens) }));
        ark.value = { ...ark.value, sendt: true, at };
      } catch (e) { error.value = e.message; }
      sending.value = false;
    }
    // TV-en fant en tekst som er lik en annens: åpne skjemaet igjen.
    watch(() => (ark.value && egen.value && egen.value.retur && egen.value.retur[mySeat.value]) || null, (r) => {
      if (r && ark.value.sendt && r.at === ark.value.at) ark.value = { ...ark.value, sendt: false, retur: r.feil };
    }, { immediate: true });
    const endreArk = () => { ark.value = { ...ark.value, sendt: false }; };
    const stemLengde = (id) => write(st.value.round, id);
    const pakkeKode = ref(''), pakkeNavn = ref('');
    const sendPakke = (kode) => { const k = E.rensKode(kode); pakkeKode.value = ''; return command(`pakke ${k || '-'}`); };
    const sendLagre = () => { const n = E.rens(pakkeNavn.value).slice(0, E.MAKS.navn); if (n) { pakkeNavn.value = ''; return command(`lagre ${n}`); } };

    /* ---------- 👍 og 👎 ---------- */
    const kanVurdere = computed(() => FERDIG.includes(st.value.phase) && !!task.value);
    const vurdertAv = (seat) => (((data.value && data.value.vurdert) || {})[task.value && task.value.id] || {})[seat];
    const minVurdering = computed(() => (mySeat.value && task.value ? vurdertAv(mySeat.value) : undefined));
    async function vurder(v) {
      try { await S.vote(code.value, task.value.id, mySeat.value, minVurdering.value === v ? null : v); } catch (e) { error.value = e.message; }
    }
    // TV-en sperrer oppgaven når minst halvparten av dem i runden har gitt 👎.
    watch(() => (screen.value === 'host' && kanVurdere.value ? `${task.value.id}|${ids.value.map((s) => vurdertAv(s) || '').join()}` : ''), (v) => {
      if (!v) return;
      const spill = task.value.kilde === 'egen' ? 'egen' : task.value.spill, gamle = liste('sperret', spill), navn = task.value.id;
      const deler = task.value.kilde !== 'egen' ? [navn] : task.value.spill === 'men' ? [] : /^k~/.test(navn) ? [navn] : [];
      const ja = K.sperres(Object.fromEntries(ids.value.map((s) => [s, vurdertAv(s)])), ids.value);
      const nye = ja ? [...new Set([...gamle, ...deler])] : gamle.filter((x) => !deler.includes(x));
      if (nye.join() !== gamle.join()) S.writeBlocked(code.value, spill, nye.slice(-800)).catch(() => {});
    });

    /* ---------- Beskjeder fra mobilene ---------- */
    const playing = computed(() => PAGAR.includes(st.value.phase));
    const COMMAND = {
      fkart: (i, xy) => fkartFlytt(i, xy),
      fkartenig: () => fkartEnig(),
      par: () => setState({ par: st.value.par === false }),
      fstart: () => fellesStart(),
      fflytt: (arg) => fellesFlytt(arg),
      fenig: () => fellesEnig(),
      hopp: () => { if (playing.value) next(); },
      stopp: () => { if (st.value.phase !== 'menu') toMenu(); },
      stilling: () => { if (!playing.value) toScore(); },
      ferdig: () => judge(),
      krangel: () => { if (st.value.phase === 'lists' && st.value.rank.fight === null && sim.value < 100) fight(); },
      ferdigkrangel: () => { if (st.value.phase === 'lists') endFight(); },
      bytte: () => { if (st.value.phase === 'lists' && two.value && !did('swap')) twist('swap'); },
      sjanse: () => { if (st.value.phase === 'lists' && !did('again')) twist('again'); },
      tilbake: () => { if (st.value.phase === 'rank' && st.value.rank.lists) cancelTwist(); },
      nullstill: () => resetScore(),
      lyd: () => setState({ muted: !st.value.muted }),
      musikk: () => setState({ musikk: st.value.musikk === false }),
      igjen: async () => { await S.clearUsed(code.value); await setState({ used: [] }); },
      flere: () => { if (st.value.phase === 'egenferdig') egenFlere(); },
      slutt: () => { if (st.value.egen) egenSlutt(); },
      lagre: (...ord) => { if (st.value.egen) lagrePakke(ord.join(' ')); },
      pakke: (kode) => { if (st.value.phase === 'egenlengde') brukPakke(kode); },
      utenpakke: () => { if (st.value.phase === 'egenlengde') setState({ egen: { ...st.value.egen, fra: [], feil: '' } }); },
      avslutt: () => endRoom(),
      merge: (a, b) => merge(a, b),
      likt: () => { if (hjerne.value && hjerneSist.value && !hjerne.value.klart) setHjerne(H.godkjenn(hjerne.value)); },
      fjern: (seat) => { if (players.value.some((x) => x.seat === seat)) free(seat); }
    };
    const command = (what) => write(COMMANDS, `${st.value.cmd} ${what}`);
    watch(() => (screen.value === 'host' ? JSON.stringify(answersIn(COMMANDS)) + st.value.cmd : ''), () => {
      if (screen.value !== 'host') return;
      for (const x of players.value) {
        const [n, what, ...args] = String(answersIn(COMMANDS)[x.seat] || '').split(' ');
        if (n !== String(st.value.cmd) || !COMMAND[what]) continue;
        setState({ cmd: st.value.cmd + 1 });
        cmdSeat = x.seat;
        Promise.resolve(COMMAND[what](...args)).catch((e) => { error.value = e.message; });
        return;
      }
    });
    /* ---------- Lyd (bare på TV-en) ---------- */
    const onHost = (get, fn) => watch(() => (screen.value === 'host' ? get() : null), (now2, before) => { if (now2 !== null && before !== null && before !== undefined) fn(now2, before); });
    const more = (get, name) => onHost(get, (a, b) => { if (a > b) sfx(name); });
    watch(() => st.value.muted, (v) => setMuted(v), { immediate: true });
    // Julemusikken går på TV-en. Nettleseren slipper den ut etter det første klikket, så vi ser etter jevnlig.
    const julemusikk = () => Julemusikk.spill(lydkontekst(), screen.value === 'host' && !!st.value.jul && !st.value.muted && st.value.musikk !== false);
    const musikkKlokke = setInterval(julemusikk, 500);
    onBeforeUnmount(() => { clearInterval(musikkKlokke); Julemusikk.spill(null, false); });
    // Poengene i rommet samles på forsiden. Verten skriver en tabell per spill (navn -> poeng).
    const sendtPoeng = {};
    watch(() => (screen.value === 'host' && code.value ? JSON.stringify([players.value.map((x) => [x.seat, x.name]), st.value.points]) : ''), (v) => {
      if (!v) return;
      Object.entries(st.value.points).forEach(([g, per]) => {
        if (!/^[a-z]{2,20}$/.test(g)) return;
        const tabell = {};
        players.value.forEach((x) => { if ((per[x.seat] || 0) > 0 && x.name) tabell[x.name] = per[x.seat]; });
        const k = code.value + g + JSON.stringify(tabell);
        if (Object.keys(tabell).length && sendtPoeng[code.value + g] !== k) { sendtPoeng[code.value + g] = k; S.writePoints(code.value, g, tabell).catch(() => {}); }
      });
    }, { immediate: true });
    // Enighet og likhet per spill, til poengoversikten på forsiden (nøkkelen «stat»; tall som [id, prosent, runder]).
    let sendtStat = '';
    watch(() => (screen.value === 'host' && code.value ? JSON.stringify([...perGame.value.map((g) => [g.id, g.pct, g.n]), ...likeness.value.map((g) => [g.id, g.pct, st.value.stats[g.id].n])].slice(0, 30)) : ''), (v) => {
      if (!v || v === '[]' || v === sendtStat) return;
      sendtStat = v; S.writePoints(code.value, 'stat', JSON.parse(v)).catch(() => {});
    }, { immediate: true });
    more(() => players.value.length, 'join');
    more(() => readyCount.value, 'ready');
    more(() => voteCount.value, 'vote');
    /** Hvor mange som har svart i runden. */
    more(() => {
      const p = st.value.phase;
      if (p === 'ask') return Object.keys(answers.value).length;
      if (p === 'form') return ids.value.filter((x) => formAnswer(x) !== null).length;
      if (p === 'midt') return midtSvarer.value.filter((x) => midtSvar(x) !== null).length;
      if (p === 'hjerne') return ids.value.filter((x) => hjerneOrd(x) !== null).length;
      if (p === 'rank' && rank.value) return ids.value.filter(rankDone).length;
      return 0;
    }, 'lock');
    onHost(() => `${st.value.phase}|${st.value.round}`, (a, b) => {
      const [p, r] = a.split('|'), [bp, br] = b.split('|');
      if (playing.value && (r !== br || !['argue', 'ask'].includes(bp)) && !(p === 'rank' && bp === 'rank')) sfx('start');
      else if (p === 'ask' && bp === 'argue') sfx('end');
      else if (p === 'reveal') sfx(verdict.value && verdict.value.agree ? 'agree' : 'apart');
      else if (p === 'formreveal') sfx(st.value.result.sim >= 50 ? 'agree' : 'apart');
      else if (p === 'midtferdig') sfx(midtFasit.value && midtFasit.value.pct >= 60 ? 'agree' : 'apart');
      else if (p === 'hjerneferdig') sfx(st.value.hjerne.klart ? 'agree' : 'apart');
      else if (p === 'lists') sfx('reveal');
      else if (p === 'turndone') sfx('done');
    });
    onHost(() => (st.value.phase === 'argue' && !prepLeft.value && secondsLeft.value <= 5 ? secondsLeft.value : st.value.phase === 'lists' && rank.value && rank.value.fight !== null && fightLeft.value <= 5 ? fightLeft.value : st.value.phase === 'form' && motor.value === 'tegn' && tegnLeft.value <= 5 ? tegnLeft.value : soldLeft.value !== null && soldLeft.value <= 3 ? soldLeft.value : 99), (n) => { if (n > 0 && n < 99) sfx('tick'); });
    onHost(() => (st.value.phase === 'auction' && turn.value && turn.value.high ? `${turn.value.turn}|${turn.value.high.amount}|${turn.value.high.seat}` : ''), (a) => { if (a) sfx('bid'); });
    onHost(() => (turn.value && turn.value.last && ['auction'].includes(st.value.phase) ? `${st.value.round}|${turn.value.turn}` : ''), (a, b) => { if (a && b !== a) sfx('sold'); });

    const menuOpen = ref(false);
    /** Fra menyen på mobilen. De som ikke kan angres, må trykkes to ganger. */
    function menuCommand(what, sure) {
      const run = () => { menuOpen.value = false; return command(what); };
      return sure ? confirm(what, run) : run();
    }
    watch(() => st.value.phase, () => { menuOpen.value = false; });

    // Når alle har svart, avsløres svarene av seg selv etter et lite øyeblikk.
    let revealTimer = null;
    watch(() => [screen.value, st.value.phase, st.value.round, allIn.value].join(), () => {
      clearTimeout(revealTimer);
      if (screen.value === 'host' && st.value.phase === 'ask' && allIn.value) revealTimer = setTimeout(reveal, WAIT.reveal);
    });
    // Alle klare: neste runde etter en runde, ellers avstemning eller start av spillet dere er inne i. Alle har stemt: vinneren starter.
    let readyTimer = null;
    watch(() => [screen.value, st.value.phase, st.value.round, st.value.home, allReady.value, allVoted.value, leaders.value.join()].join('|'), () => {
      clearTimeout(readyTimer);
      if (screen.value !== 'host') return;
      const home = st.value.phase === 'menu' && st.value.home;
      if (allReady.value && home) readyTimer = setTimeout(() => { setState({ home: null }); nextTask(home); }, WAIT.ready);
      // Etter en runde fortsetter dere med det samme (egen modus, «Overrask oss» eller ett spill),
      // også om dere har vært innom stillingen. «Til oversikten» i menyen går ut.
      else if (allReady.value && st.value.mode && [...FERDIG, 'score'].includes(st.value.phase)) readyTimer = setTimeout(next, WAIT.ready);
      else if (allReady.value) readyTimer = setTimeout(toVote, WAIT.ready);
      else if (allVoted.value) readyTimer = setTimeout(() => nextTask(pick(leaders.value)), WAIT.vote);
    });
    /** Verten tar imot turen: gyldige svar fra den som har tur, og spillere som har gått. */
    function setTurn(t, done) {
      const high = t.free && t.high, old0 = st.value.turn;
      t = { ...t, until: !high ? null : old0 && old0.until && old0.high && old0.turn === t.turn && old0.high.amount === high.amount ? old0.until : Date.now() + SOLD_SECONDS * 1000 };
      const s = st.value, old = s.stats[s.game] || { n: 0 };
      return setState(done ? { turn: t, phase: 'turndone', points: allePoeng(s, F.FULL), stats: { ...s.stats, [s.game]: { n: old.n + 1 } } } : { turn: t });
    }
    function stepTurn() {
      if (screen.value !== 'host' || !['auction'].includes(st.value.phase) || !turn.value) return;
      const t = turn.value, gone = locked.value ? null : t.order.find((x) => !ids.value.includes(x));
      if (gone) {
        const next = T.without(t, gone);
        setTurn(next, T.isDone(next));
        return;
      }
      const sent = answersIn(st.value.round);
      for (const seat of t.free ? t.order : [t.seat]) {
        const what = T.readTurn(sent[seat], t.turn), next = what === null ? null : T.move(t, seat, what);
        if (next) { setTurn(next, T.isDone(next)); return; }
      }
    }
    const sellNow = () => { const next = turn.value && T.sold(turn.value); if (next) setTurn(next, T.isDone(next)); };
    watch(() => [screen.value, st.value.phase, JSON.stringify(turn.value), ids.value.join(), JSON.stringify(answersIn(st.value.round))].join('|'), stepTurn);
    let formTimer = null;
    watch(() => [screen.value, st.value.round, formAllIn.value].join(), () => {
      clearTimeout(formTimer);
      if (screen.value === 'host' && formAllIn.value) formTimer = setTimeout(showForm, WAIT.reveal);
    });
    onHost(() => (hjerne.value ? `${st.value.round}|${hjerne.value.steg}` : ''), (a, b) => { if (a && b && a.split('|')[0] === b.split('|')[0]) sfx('reveal'); });
    onHost(() => (midt.value ? `${st.value.round}|${midt.value.steg}` : ''), (a, b) => { if (/gjett$/.test(a) && b) sfx('reveal'); });
    // Går den som skulle skrive hintet, blir det en ny oppgave.
    watch(() => screen.value === 'host' && !locked.value && st.value.phase === 'midt' && !!midt.value && midt.value.steg === 'hint' && !ids.value.includes(midt.value.giver) && full.value, (borte) => { if (borte) next(); });
    let midtTimer = null;
    watch(() => [screen.value, st.value.round, midt.value && midt.value.steg, midtAllIn.value].join(), () => {
      clearTimeout(midtTimer);
      if (screen.value === 'host' && midtAllIn.value) midtTimer = setTimeout(midtNeste, WAIT.reveal);
    });
    let hjerneTimer = null;
    watch(() => [screen.value, st.value.round, hjerne.value && hjerne.value.steg, hjerneAllIn.value].join(), () => {
      clearTimeout(hjerneTimer);
      if (screen.value === 'host' && hjerneAllIn.value) hjerneTimer = setTimeout(hjerneNeste, WAIT.reveal);
    });
    let listTimer = null;
    watch(() => [screen.value, st.value.round, rankAllIn.value].join(), () => {
      clearTimeout(listTimer);
      if (screen.value === 'host' && rankAllIn.value) listTimer = setTimeout(showLists, WAIT.reveal);
    });
    const tick = setInterval(() => {
      now.value = Date.now();
      const d = st.value.duel;
      if (screen.value === 'host' && st.value.phase === 'argue' && d && d.end && now.value >= d.end) judge();
      const k = st.value.rank, t = st.value.turn;
      if (screen.value === 'host' && st.value.phase === 'lists' && k && k.end && now.value >= k.end) endFight();
      // Ett sekund ekstra, så den siste streken kommer fram.
      if (screen.value === 'host' && st.value.phase === 'form' && motor.value === 'tegn' && st.value.tegn && now.value >= st.value.tegn.end + 1000) showForm(true);
      if (screen.value === 'host' && st.value.phase === 'auction' && t && t.until && now.value >= t.until) sellNow();
    }, 200);

    const joinUrl = computed(() => `${BASE.href}?rom=${code.value}${EMU ? '&emu' : ''}`);
    const shortUrl = computed(() => (BASE.host + BASE.pathname).replace(/\/$/, ''));
    const qrSvg = computed(() => {
      if (!code.value || typeof qrcode !== 'function') return '';
      const q = qrcode(0, 'M');
      q.addData(joinUrl.value);
      q.make();
      return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    });
    function fullscreen() {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    }

    /* ---------- Mobilen ---------- */
    const myAnswer = computed(() => (mySeat.value ? answers.value[mySeat.value] : undefined));
    const myTurn = computed(() => st.value.phase === 'ask' && voters.value.includes(mySeat.value));
    async function answer(id) {
      sending.value = true;
      if (navigator.vibrate) navigator.vibrate(20);
      try { await S.writeAnswer(code.value, st.value.round, mySeat.value, id); } catch (e) { error.value = e.message; }
      sending.value = false;
    }

    async function write(round, value) {
      sending.value = true;
      if (navigator.vibrate) navigator.vibrate(20);
      try { await S.writeAnswer(code.value, round, mySeat.value, value); } catch (e) { error.value = e.message; }
      sending.value = false;
    }
    const toggleReady = () => write(st.value.round + 1, isReady(mySeat.value) ? 'nei' : 'klar');
    const castVote = (id) => write(st.value.round, id);
    async function send(value) {
      sending.value = true;
      try { await S.writeAnswer(code.value, st.value.round, mySeat.value, JSON.stringify(value)); } catch (e) { error.value = e.message; }
      sending.value = false;
    }
    // Halv tegning og Samme hjerne på mobilen.
    const streker = ref([]), farge = ref(0), ordet = ref('');
    const minDel = computed(() => (st.value.tegn && mySeat.value ? D.del(st.value.tegn.grupper, mySeat.value) : null));
    const tegnFullt = computed(() => JSON.stringify(streker.value).length > D.MAKS - 40);
    const tegnKo = { kjorer: false, neste: null };
    /** Lagrer etter hver strek, så ingenting går tapt når tiden er ute eller siden lastes på nytt. Én skriving om gangen. */
    async function lagreTegning(ferdig) {
      tegnKo.neste = [st.value.round, D.skriv(st.value.round, streker.value, ferdig)];
      if (tegnKo.kjorer) return;
      tegnKo.kjorer = true;
      while (tegnKo.neste) {
        const [runde, tekst] = tegnKo.neste;
        tegnKo.neste = null;
        if (runde !== st.value.round) continue;
        try { await S.writeDrawing(code.value, mySeat.value, tekst); } catch (e) { error.value = e.message; }
      }
      tegnKo.kjorer = false;
    }
    const tegnPunkt = (e) => {
      const box = e.currentTarget.getBoundingClientRect(), to = (v, max) => Math.max(0, Math.min(max, Math.round(max * v)));
      return [to((e.clientX - box.left) / box.width, D.B), to((e.clientY - box.top) / box.height, D.H)];
    };
    let tegner = false;
    function tegnNed(e) {
      if (tegnFullt.value) return;
      tegner = true;
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      streker.value = [...streker.value, [farge.value, ...tegnPunkt(e)]];
    }
    function tegnDra(e) {
      if (!tegner || tegnFullt.value) return;
      const p = tegnPunkt(e), s = streker.value[streker.value.length - 1];
      if (Math.hypot(p[0] - s[s.length - 2], p[1] - s[s.length - 1]) < 3) return;
      streker.value = [...streker.value.slice(0, -1), [...s, ...p]];
    }
    function tegnOpp() { if (tegner) { tegner = false; lagreTegning(false); } }
    const tegnAngre = () => { streker.value = streker.value.slice(0, -1); lagreTegning(false); };
    const tegnFerdig = () => lagreTegning(true);
    // Midt imellom på mobilen: hintet og gjettingene.
    const hintet = ref(''), gjett = ref({});
    const hintFeil = computed(() => (hintet.value ? M.feil(hintet.value) : null));
    const midtAndre = computed(() => (midt.value && mySeat.value ? M.andre(midt.value, mySeat.value) : []));
    const sendHint = async () => { if (midt.value && !M.feil(hintet.value)) await send({ s: 'hint', t: M.rens(hintet.value) }); };
    const sendGjett = () => send({ s: 'gjett', v: Object.fromEntries(midtAndre.value.map((p) => [p, Number(gjett.value[p])])) });
    watch(() => (midt.value ? `${st.value.round}|${midt.value.steg}|${mySeat.value}` : ''), () => { hintet.value = ''; gjett.value = Object.fromEntries(midtAndre.value.map((p) => [p, 50])); }, { immediate: true });
    const ordFeil = computed(() => (hjerne.value && ordet.value ? H.feil(ordet.value, hjerne.value) : null));
    const sendOrd = async () => { if (hjerne.value && !H.feil(ordet.value, hjerne.value)) await send({ s: hjerne.value.steg, t: H.rens(ordet.value) }); };
    watch(() => (hjerne.value ? `${st.value.round}|${hjerne.value.steg}` : ''), () => { ordet.value = ''; });
    // Utkastet til svaret i fase 3. Nullstilles hver runde.
    const form = ref({});
    watch(() => [screen.value, st.value.round, st.value.game, mySeat.value].join(), () => {
      spot.value = motor.value === 'kart' ? 0 : null;
      mergePick.value = null;
      ordet.value = '';
      farge.value = 0;
      streker.value = motor.value === 'tegn' && mySeat.value ? (tegning(mySeat.value) || { streker: [] }).streker : [];
      form.value = { own: null, guess: null, texts: Array(F.LIST).fill(''), map: task.value && task.value.items ? task.value.items.map(() => null) : [], price: '', roles: [null, null, null], picks: [], points: task.value && task.value.items ? task.value.items.map(() => 0) : [] };
    }, { immediate: true });
    const fspot = ref(null);
    /** Trykk nær en ting for å velge den, ellers flyttes den valgte dit. */
    function fkartTap(e) {
      const f = st.value.fkart;
      if (!f || f.ferdig) return;
      const p = mapPoint(e);
      const near = f.pos.map((q, i) => ({ i, d: Math.hypot(q[0] - p[0], q[1] - p[1]) })).sort((x, y) => x.d - y.d)[0];
      if (near.d < 9) { fspot.value = near.i; return; }
      if (fspot.value !== null) command(`fkart ${fspot.value} ${p[0]}-${p[1]}`);
    }
    /** Hva som kom ut av gjetting eller felles kart, for TV-en. */
    const parLinje = computed(() => {
      const r = st.value.result;
      if (!r || !r.gained || !(r.guesses || r.felles) || ids.value.length !== 2) return '';
      const navn = (x) => (players.value.find((p) => p.seat === x) || {}).name;
      const del = ids.value.map((x) => `${navn(x)} +${r.gained[x]}`).join(', ');
      return r.guesses ? `Gjetting: ${del}.` : `Felles kart. Poeng etter hvor nær eget kart var: ${del}.`;
    });
    const mineSent = computed(() => !!mySeat.value && formAnswer(mySeat.value) !== null);
    /** Gir en ting en skjebne. Har en annen den fra før, bytter de. */
    function setRole(i, role) {
      const roles = form.value.roles.slice(), taken = roles.indexOf(role);
      if (taken >= 0 && taken !== i) roles[taken] = roles[i];
      roles[i] = role;
      form.value.roles = roles;
    }
    function togglePick(i) {
      const p = form.value.picks;
      if (p.includes(i)) form.value.picks = p.filter((x) => x !== i);
      else if (p.length < F.PICKS) form.value.picks = [...p, i];
    }
    const pointsLeft = computed(() => 100 - form.value.points.reduce((t, x) => t + x, 0));
    function addPoints(i, d) {
      const p = form.value.points.slice(), next = p[i] + d;
      if (next < 0 || d > pointsLeft.value) return;
      p[i] = next;
      form.value.points = p;
    }
    const price = computed(() => { const t = String(form.value.price).replace(/\s/g, ''); return /^\d{1,9}$/.test(t) ? Number(t) : null; });
    const formValue = computed(() => ({
      skala: { own: form.value.own, guess: form.value.guess }, pris: price.value, bytt: form.value.roles, oy: form.value.picks, hundre: form.value.points, liste: form.value.texts, kart: form.value.map, kjenner: { own: form.value.own, guess: form.value.guess, om: mySeat.value ? F.gjetterPa(ids.value, mySeat.value) : '' }
    }[motor.value]));
    const formReady = computed(() => !!motor.value && !!task.value && F.read(motor.value, JSON.stringify(formValue.value), task.value) !== null);
    const sendForm = () => { if (formReady.value) send(formValue.value); };
    /** Kartet: trykk på en ting og så på kartet, eller dra den. */
    function mapPoint(e) {
      const box = e.currentTarget.getBoundingClientRect(), to = (v) => Math.max(0, Math.min(100, Math.round(100 * v)));
      return [to((e.clientX - box.left) / box.width), to(1 - (e.clientY - box.top) / box.height)];
    }
    function mapDown(e) {
      const p = mapPoint(e), box = e.currentTarget;
      const near = form.value.map.map((q, i) => ({ i, d: q ? Math.hypot(q[0] - p[0], q[1] - p[1]) : 999 })).sort((a, b) => a.d - b.d)[0];
      if (near.d < 9) spot.value = near.i;
      else if (spot.value === null || form.value.map[spot.value]) { const free = form.value.map.findIndex((q) => !q); if (free >= 0) spot.value = free; else if (spot.value === null) return; }
      try { box.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      mapMove(e, true);
    }
    function mapMove(e, down) {
      if (spot.value === null || (!down && !e.buttons)) return;
      form.value.map = form.value.map.map((q, i) => (i === spot.value ? mapPoint(e) : q));
    }
    function mapUp() { const free = form.value.map.findIndex((q) => !q); spot.value = free >= 0 ? free : spot.value; }
    const sendTurn = (move) => write(st.value.round, `${turn.value.turn}:${move}`);
    const sendNever = () => send(-1);

    const placed = computed(() => (rank.value && rank.value.step === 'blind' && mySeat.value ? rankAnswer(mySeat.value) : []));
    const slots = computed(() => (rank.value ? R.toList(rank.value.order, placed.value) : []));
    const current = computed(() => (rank.value && task.value && placed.value.length < R.SIZE ? task.value.items[rank.value.order[placed.value.length]] : ''));
    function place(slot) {
      if (sending.value || slots.value[slot] !== null) return;
      if (navigator.vibrate) navigator.vibrate(20);
      return send([...placed.value, slot]);
    }
    // Ett bytte: én ting i den andres liste til en ny plass. Ny sjanse: egen liste som kan dras i.
    const swapPick = ref(null), swapTo = ref(null), draft = ref([]);
    watch(() => [screen.value, st.value.round, rank.value && rank.value.step, mySeat.value].join(), () => {
      swapPick.value = null;
      swapTo.value = null;
      if (screen.value === 'player' && !inRound.value) draft.value = [];
      else if (screen.value === 'player' && rank.value && rank.value.step === 'full' && mySeat.value) draft.value = rank.value.order.slice();
      else if (screen.value === 'player' && rank.value && rank.value.lists && mySeat.value) draft.value = (rank.value.step === 'again' && rankAnswer(mySeat.value)) || rank.value.lists[mySeat.value].slice();
    }, { immediate: true });
    const theirs = computed(() => (rank.value && rank.value.lists && mySeat.value && rank.value.lists[other(mySeat.value)]) || []);
    /** Med flere enn to: svarene gruppert etter valg, flest først. */
    const groups = computed(() => {
      const r = st.value.result;
      if (st.value.phase !== 'reveal' || !r) return [];
      return options.value.map((o) => ({ ...o, who: players.value.filter((x) => r.answers[x.seat] === o.id) })).filter((g) => g.who.length || options.value.length <= 2).sort((x, y) => y.who.length - x.who.length);
    });
    const perRow = computed(() => { const n = ids.value.length; return n <= 4 ? n : n <= 6 ? 3 : 4; });
    const inRound = computed(() => ids.value.includes(mySeat.value));
    const preview = computed(() => (swapTo.value === null ? theirs.value : R.move(theirs.value, theirs.value.indexOf(swapPick.value), swapTo.value)));
    function tapSwap(pos) {
      if (swapPick.value === null) { swapPick.value = theirs.value[pos]; return; }
      if (preview.value[pos] === swapPick.value) { swapPick.value = null; swapTo.value = null; return; }
      swapTo.value = theirs.value.indexOf(swapPick.value) === pos ? null : pos;
    }
    const sendSwap = () => send({ item: swapPick.value, to: swapTo.value });
    const moveDraft = (from, to) => { draft.value = R.move(draft.value, from, to); };
    const sendDraft = () => send(draft.value);

    function onKey(e) {
      if (screen.value === 'host' && e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.target.closest('input')) fullscreen();
    }
    const CONFETTI = [...Array(28).keys()].map((i) => ({ left: (i * 37 + 11) % 100, delay: (i % 7) * 0.06, turn: (i * 83) % 360, c: 'abcdefg'[i % 7] }));
    onMounted(() => { window.addEventListener('keydown', onKey); window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock); resume(); autoStart(); });
    onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); clearInterval(tick); });

    const rom = {
      dommen, midt, midtSvarer, midtSvar, midtFasit, midtAndre, hintet, hintFeil, sendHint, gjett, sendGjett, HINT_LENGDE: M.LENGDE,
      hjerne, hjerneOrd, hjerneSist, hjerneVerdict, ordet, ordFeil, sendOrd, HJERNE_MAKS: H.MAKS, ORD_LENGDE: H.LENGDE,
      figurer, tegnLeft, streker, farge, minDel, tegnFullt, tegnNed, tegnDra, tegnOpp, tegnAngre, tegnFerdig, bane: D.bane, FARGER: D.FARGER, MERKER: D.MERKER, TB: D.B, TH: D.H,
      gjetterPa: (s) => F.gjetterPa(ids.value, s), treff: F.treff, match, mergePick, mergeTap, farthest, spot, mapDown, mapMove, mapUp, turn, turnSeat, isFree, canAct, isOut, teamOf, slotsLeft, bid, bidMin, bidMax, sendTurn, canReady, isReady, readyCount, allReady, voteOf, votersFor, voteCount, allVoted, leaders, toVote, toggleReady, castVote, groups, perRow, egen, pott, avTekst, kravSum, framdrift, erFerdig, ark, skrevet, feltFeil, arkFeil, rettet, byttSpill, sendArk, endreArk, lengdeStemme, stemLengde, pakkeKode, pakkeNavn, sendPakke, sendLagre, kanVurdere, minVurdering, vurder, LENGDER: E.LENGDER, HINT: E.HINT, MAKS: E.MAKS, GAME,
      CONFETTI, jul, playing, command, menuOpen, menuCommand, prepLeft, soldLeft, goOut, players, active, two, othersName, lobby, inRound, pageUrl, invited, home, homeScore, preset, openGame, toHub, pointSum, screen, error, busyText, code, name, joinCode, pin, confirming, sending, st, locked, seats, nameOf, full, mySeat, game, task, options, optionText,
      answers, voters, allIn, duelSide, secondsLeft, menu, total, perGame, duels, verdict, createRoom, openLocked, join, leave, play, next,
      judge, toMenu, toScore, free, freeTv,  shortUrl, qrSvg, fullscreen, myAnswer, myTurn, answer, other,
      rank, rankDone, rankStatus, sim, simBefore, fightLeft, did, links, isHot, movedText, ranked, twist, fight, endFight, cancelTwist,
      placed, slots, current, place, swapPick, swapTo, preview, tapSwap, sendSwap, draft, moveDraft, sendDraft,
      fspot, fkartTap, parLinje, motor, formAnswer, formSaid, picksOf, rolesOf, formVerdict, likeness, hasPoints, form, mineSent, setRole, togglePick, pointsLeft, addPoints, formReady, sendForm, sendNever,
      ROLES: F.ROLES, PICKS: F.PICKS, STEP: F.STEP, kroner: F.kroner,
      cleanCode: S.cleanCode
    };
    provide('spill', rom);
    return rom;
  }
})).mount('#app');

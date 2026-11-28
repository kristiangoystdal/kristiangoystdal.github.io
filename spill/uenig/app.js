// Uenig: TV-en er verten, de to mobilene er spillerne på plass a og b.
import * as S from './sync.js';
import { GAMES, TASKS } from './packs.js';
import * as R from './rank.js';
import { Sorter } from './sorter.js';

const { createApp, ref, computed, watch, onMounted, onBeforeUnmount } = Vue;

const SESSION = 'uenig-session-v1';
const NAME = 'uenig-name-v1';
const SECONDS = 30;
const FIGHT_SECONDS = 60;
const params = new URLSearchParams(location.search);
const EMU = params.has('emu');

const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const save = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privat modus */ } };
const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const other = (seat) => (seat === 'a' ? 'b' : 'a');
const GAME = Object.fromEntries(GAMES.map((g) => [g.id, g]));
const TASK = Object.fromEntries(TASKS.map((t) => [t.id, t]));

// fase: menu | argue (Forsvareren snakker) | ask | reveal | score
// rangering: rank (begge svarer, rank.step sier på hva) | lists (listene på TV-en)
// rank: { step: blind | swap | again, order, lists: {a, b}, sims: [], fight, end, swaps, moved, done: [] }
const freshState = () => ({ phase: 'menu', round: 0, mode: null, game: null, task: null, duel: null, rank: null, result: null, used: [], stats: {}, points: { a: 0, b: 0 } });

createApp({
  components: { Sorter },
  setup() {
    const screen = ref('start'); // start | busy | host | player
    const error = ref('');
    const busyText = ref('');
    const uid = ref(null);
    const code = ref('');
    const data = ref(null);
    const name = ref(load(NAME) || '');
    const joinCode = ref(S.cleanCode(params.get('rom')));
    const pin = ref('');
    const confirming = ref('');
    const sending = ref(false);
    const now = ref(Date.now());
    let unwatch = null;

    /* ---------- Det vi vet om rommet ---------- */
    const st = computed(() => ({ ...freshState(), ...(parse(data.value && data.value.state) || {}) }));
    const locked = computed(() => S.isLocked(code.value));
    const seats = computed(() => {
      const p = (data.value && data.value.players) || {};
      return ['a', 'b'].map((seat) => ({ seat, name: p[seat] ? p[seat].name : '', uid: p[seat] ? p[seat].uid : null }));
    });
    const nameOf = (seat) => (seats.value.find((x) => x.seat === seat) || {}).name || (seat === 'a' ? 'Spiller 1' : 'Spiller 2');
    const full = computed(() => seats.value.every((x) => x.uid));
    const mySeat = computed(() => (seats.value.find((x) => x.uid === uid.value) || {}).seat || null);
    const game = computed(() => GAME[st.value.game] || null);
    const task = computed(() => TASK[st.value.task] || null);
    const options = computed(() => {
      if (!game.value) return [];
      if (game.value.rang) return [];
      if (game.value.valg === 'personer') return ['a', 'b'].map((seat) => ({ id: seat, text: nameOf(seat), seat }));
      return game.value.valg.map((text, i) => ({ id: String(i), text }));
    });
    const optionText = (id) => (options.value.find((o) => o.id === id) || {}).text || '';
    const answers = computed(() => {
      const raw = ((data.value && data.value.answers) || {})['r' + st.value.round] || {};
      return Object.fromEntries(Object.entries(raw).filter(([, v]) => options.value.some((o) => o.id === v)));
    });
    /** Plassene som skal svare denne runden. I Forsvareren svarer bare dommeren. */
    const voters = computed(() => (st.value.duel ? [other(st.value.duel.seat)] : ['a', 'b']));
    const allIn = computed(() => voters.value.every((s) => answers.value[s] !== undefined));
    /* ---------- Rangering ---------- */
    const rank = computed(() => st.value.rank || null);
    const rankRaw = computed(() => ((data.value && data.value.answers) || {})['r' + st.value.round] || {});
    /** Svaret fra én plass på steget vi er på: plasser så langt, et bytte eller en ny liste. */
    const rankAnswer = (seat) => {
      const k = rank.value, raw = rankRaw.value[seat];
      if (!k || raw === undefined) return k && k.step === 'blind' ? [] : null;
      if (k.step === 'blind') return R.readPlaced(raw);
      if (k.step === 'swap') return R.readSwap(raw, k.lists[other(seat)]);
      return R.readList(raw);
    };
    const rankDone = (seat) => { const x = rankAnswer(seat); return rank.value && rank.value.step === 'blind' ? x.length === R.SIZE : !!x; };
    const rankAllIn = computed(() => st.value.phase === 'rank' && !!rank.value && rankDone('a') && rankDone('b'));
    const rankStatus = (seat) => (rankDone(seat) ? 'Klar' : rank.value.step === 'blind' ? `${rankAnswer(seat).length} av ${R.SIZE}` : 'Tenker …');
    const sim = computed(() => (rank.value && rank.value.sims.length ? rank.value.sims[rank.value.sims.length - 1] : null));
    const simBefore = computed(() => (rank.value && rank.value.sims.length > 1 ? rank.value.sims[rank.value.sims.length - 2] : null));
    const fightLeft = computed(() => (rank.value && rank.value.end ? Math.max(0, Math.min(FIGHT_SECONDS, Math.ceil((rank.value.end - now.value) / 1000))) : FIGHT_SECONDS));
    const did = (twist) => !!rank.value && rank.value.done.includes(twist);
    /** Linjene mellom listene på TV-en (100 × 800). */
    const links = computed(() => (rank.value && rank.value.lists ? rank.value.lists.a.map((item, i) => ({ item, y1: i * 100 + 50, y2: rank.value.lists.b.indexOf(item) * 100 + 50 })) : []));
    const isHot = (item) => !!rank.value && (rank.value.fight === item || (rank.value.swaps && Object.values(rank.value.swaps).some((x) => x.item === item)));
    const movedText = computed(() => {
      const m = rank.value && rank.value.moved;
      if (!m) return '';
      if (m.a === m.b) return m.a ? 'Dere flyttet dere like mye.' : 'Ingen flyttet noe som helst.';
      return `${nameOf(m.a > m.b ? 'a' : 'b')} flyttet seg mest.`;
    });

    const duelSide = computed(() => (st.value.duel && st.value.duel.side === 'mot' ? 'mot' : 'for'));
    const secondsLeft = computed(() => (st.value.duel && st.value.duel.end ? Math.max(0, Math.min(SECONDS, Math.ceil((st.value.duel.end - now.value) / 1000))) : SECONDS));

    const menu = computed(() => GAMES.map((g) => {
      const mine = TASKS.filter((t) => t.spill === g.id);
      return { ...g, total: mine.length, left: mine.filter((t) => !st.value.used.includes(t.id)).length };
    }));
    const anyLeft = computed(() => menu.value.some((g) => g.left));
    const total = computed(() => {
      let n = 0, agree = 0;
      for (const g of GAMES) if (!g.duell && !g.rang && st.value.stats[g.id]) { n += st.value.stats[g.id].n; agree += st.value.stats[g.id].agree; }
      return { n, agree, pct: n ? Math.round(100 * agree / n) : null };
    });
    const perGame = computed(() => GAMES.filter((g) => !g.duell && !g.rang && st.value.stats[g.id]).map((g) => {
      const s = st.value.stats[g.id];
      return { id: g.id, navn: g.navn, n: s.n, agree: s.agree, pct: Math.round(100 * s.agree / s.n) };
    }));
    const ranked = computed(() => {
      let n = 0, sum = 0;
      for (const g of GAMES) if (g.rang && st.value.stats[g.id]) { n += st.value.stats[g.id].n; sum += st.value.stats[g.id].sum; }
      return { n, pct: n ? Math.round(sum / n) : null };
    });
    const duels = computed(() => (st.value.stats.forsvarer || { n: 0 }).n);

    const verdict = computed(() => {
      const r = st.value.result;
      if (!r || st.value.phase !== 'reveal') return null;
      if (st.value.duel) {
        const won = r.answers[other(st.value.duel.seat)] === '0';
        return { title: won ? `${nameOf(st.value.duel.seat)} overbeviste` : 'Ikke overbevist', text: won ? 'Ett poeng til forsvareren.' : `${nameOf(other(st.value.duel.seat))} lot seg ikke rikke.`, agree: won };
      }
      if (game.value && game.value.id === 'dom') return r.agree
        ? { title: `Dom: ${optionText(r.answers.a).toLowerCase()}`, text: 'Dommen er enstemmig.', agree: true }
        : { title: 'Dommerne er uenige', text: 'Saken må opp til muntlig behandling. Nå.', agree: false };
      return r.agree ? { title: 'Enige', text: 'Er dere helt sikre på hvorfor?', agree: true } : { title: 'Uenige', text: 'Forklar dere.', agree: false };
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
          const has = val && (role === 'host' ? val.host === uid.value : ['a', 'b'].some((s) => val.players && val.players[s] && val.players[s].uid === uid.value));
          if (!has) {
            leave();
            error.value = !val && !S.isLocked(c) ? 'Rommet er avsluttet.' : 'Denne enheten har ikke lenger en plass i rommet.';
            resolve(false);
            return;
          }
          data.value = val;
          if (!seen) { seen = true; screen.value = role; resolve(true); }
        });
      });
    }
    function leave() {
      if (unwatch) unwatch();
      unwatch = null;
      save(SESSION, null);
      data.value = null;
      code.value = '';
      screen.value = 'start';
    }
    const createRoom = () => busy('Lager rom', async () => {
      uid.value = await S.connect();
      await follow(await S.createRoom(freshState()), 'host');
    });
    function openLocked() {
      const c = S.cleanCode(pin.value);
      if (!S.isLocked(c)) { error.value = 'Koden til et fast rom er fire tall.'; return; }
      return busy('Åpner rommet', async () => {
        uid.value = await S.connect();
        await S.openLocked(c, freshState());
        await follow(c, 'host');
      });
    }
    function join() {
      const c = S.cleanCode(joinCode.value);
      const n = name.value.trim().slice(0, 20);
      if (!S.validCode(c)) { error.value = 'Koden er fire tegn. Den står på TV-en.'; return; }
      if (!n) { error.value = 'Skriv navnet ditt.'; return; }
      return busy('Kobler til', async () => {
        uid.value = await S.connect();
        await S.takeSeat(c, n);
        save(NAME, n);
        await follow(c, 'player');
      });
    }
    /** Ny innlasting: fortsett i samme rom. */
    function resume() {
      const s = load(SESSION);
      if (!s || !S.validCode(s.code) || (joinCode.value && joinCode.value !== s.code)) return;
      return busy('Kobler til igjen', async () => {
        uid.value = await S.connect();
        await follow(s.code, s.role);
      });
    }

    /* ---------- Verten ---------- */
    function setState(patch) {
      const next = { ...st.value, ...patch };
      data.value = { ...data.value, state: JSON.stringify(next) };
      return S.writeState(code.value, next).catch((e) => { error.value = e.message; });
    }
    /** Ny oppgave. mode er et spill, eller 'mix' for et tilfeldig spill hver gang. */
    async function nextTask(mode) {
      const open = menu.value.filter((g) => g.left && (mode === 'mix' || g.id === mode));
      if (!open.length) { await setState({ phase: 'menu', mode: null, game: null, task: null, duel: null, rank: null, result: null }); return; }
      const g = pick(open);
      const t = pick(TASKS.filter((x) => x.spill === g.id && !st.value.used.includes(x.id)));
      const newRank = g.rang ? { step: 'blind', order: R.shuffled(), lists: null, sims: [], fight: null, end: null, swaps: null, moved: null, done: [] } : null;
      const duel = g.duell ? { seat: pick(['a', 'b']), side: pick(['for', 'mot']), end: null } : null;
      await S.clearAnswers(code.value).catch(() => {});
      await setState({ phase: newRank ? 'rank' : duel ? 'argue' : 'ask', mode, game: g.id, task: t.id, duel, rank: newRank, result: null, round: st.value.round + 1, used: [...st.value.used, t.id] });
    }
    const play = (mode) => { if (full.value) nextTask(mode); };
    const next = () => nextTask(st.value.mode || 'mix');
    const restartGame = (id) => setState({ used: st.value.used.filter((u) => !TASK[u] || TASK[u].spill !== id) });
    const startClock = () => setState({ duel: { ...st.value.duel, end: Date.now() + SECONDS * 1000 } });
    const judge = () => { if (st.value.phase === 'argue') setState({ phase: 'ask' }); };
    function reveal() {
      if (st.value.phase !== 'ask' || !allIn.value) return;
      const s = st.value, a = { ...answers.value };
      const agree = s.duel ? null : a.a === a.b;
      const old = s.stats[s.game] || { n: 0, agree: 0 };
      const stats = { ...s.stats, [s.game]: { n: old.n + 1, agree: old.agree + (agree ? 1 : 0) } };
      const points = { ...s.points };
      if (s.duel && a[other(s.duel.seat)] === '0') points[s.duel.seat]++;
      setState({ phase: 'reveal', result: { answers: a, agree }, stats, points });
    }
    const toMenu = () => setState({ phase: 'menu', mode: null, game: null, task: null, duel: null, rank: null, result: null });
    const toScore = () => setState({ phase: 'score', game: null, task: null, duel: null, rank: null, result: null });
    /** Alle har rangert, byttet eller rangert på nytt: regn ut og vis listene. */
    function showLists() {
      if (!rankAllIn.value) return;
      const s = st.value, k = { ...s.rank, swaps: null, moved: null, fight: null, end: null };
      const a = rankAnswer('a'), b = rankAnswer('b');
      let stats = s.stats;
      if (k.step === 'blind') {
        k.lists = { a: R.toList(k.order, a), b: R.toList(k.order, b) };
        const old = s.stats[s.game] || { n: 0, sum: 0 };
        stats = { ...s.stats, [s.game]: { n: old.n + 1, sum: old.sum + R.similarity(k.lists.a, k.lists.b) } };
      } else if (k.step === 'swap') {
        const apply = (list, x) => R.move(list, list.indexOf(x.item), x.to);
        k.lists = { a: apply(k.lists.a, b), b: apply(k.lists.b, a) };
        k.swaps = { a: b, b: a };
      } else {
        k.moved = { a: R.distance(k.lists.a, a), b: R.distance(k.lists.b, b) };
        k.lists = { a, b };
      }
      if (k.step !== 'blind') k.done = [...k.done, k.step];
      k.sims = [...k.sims, R.similarity(k.lists.a, k.lists.b)];
      setState({ phase: 'lists', rank: k, stats });
    }
    /** Ett bytte eller Ny sjanse: mobilene svarer på nytt, i en ny runde. */
    async function twist(step) {
      await S.clearAnswers(code.value).catch(() => {});
      setState({ phase: 'rank', round: st.value.round + 1, rank: { ...st.value.rank, step, fight: null, end: null, swaps: null, moved: null } });
    }
    function fight() {
      const { lists } = st.value.rank;
      setState({ rank: { ...st.value.rank, fight: R.biggestFight(lists.a, lists.b).item, end: Date.now() + FIGHT_SECONDS * 1000, swaps: null, moved: null } });
    }
    const endFight = () => setState({ rank: { ...st.value.rank, fight: null, end: null } });
    const cancelTwist = () => setState({ phase: 'lists' });
    /** Knapper som ikke kan angres, må trykkes to ganger. */
    function confirm(key, fn) {
      if (confirming.value !== key) { confirming.value = key; setTimeout(() => { if (confirming.value === key) confirming.value = ''; }, 3000); return; }
      confirming.value = '';
      return Promise.resolve(fn()).catch((e) => { error.value = e.message; });
    }
    const free = (seat) => confirm('seat' + seat, () => S.freeSeat(code.value, seat));
    const freeTv = () => confirm('tv', () => S.freeHost(code.value));
    const endRoom = () => confirm('end', async () => {
      const c = code.value, keep = locked.value;
      leave();
      if (!keep) await S.deleteRoom(c);
    });
    const resetScore = () => confirm('score', () => setState({ stats: {}, points: { a: 0, b: 0 } }));

    // Når alle har svart, avsløres svarene av seg selv etter et lite øyeblikk.
    let revealTimer = null;
    watch(() => [screen.value, st.value.phase, st.value.round, allIn.value].join(), () => {
      clearTimeout(revealTimer);
      if (screen.value === 'host' && st.value.phase === 'ask' && allIn.value) revealTimer = setTimeout(reveal, 900);
    });
    let listTimer = null;
    watch(() => [screen.value, st.value.round, rankAllIn.value].join(), () => {
      clearTimeout(listTimer);
      if (screen.value === 'host' && rankAllIn.value) listTimer = setTimeout(showLists, 900);
    });
    const tick = setInterval(() => {
      now.value = Date.now();
      const d = st.value.duel;
      if (screen.value === 'host' && st.value.phase === 'argue' && d && d.end && now.value >= d.end) judge();
    }, 200);

    const joinUrl = computed(() => `${location.origin}${location.pathname}?rom=${code.value}${EMU ? '&emu' : ''}`);
    const shortUrl = computed(() => (location.host + location.pathname).replace(/index\.html$/, '').replace(/\/$/, ''));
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

    async function send(value) {
      sending.value = true;
      try { await S.writeAnswer(code.value, st.value.round, mySeat.value, JSON.stringify(value)); } catch (e) { error.value = e.message; }
      sending.value = false;
    }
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
      if (screen.value === 'player' && rank.value && rank.value.lists && mySeat.value) draft.value = (rank.value.step === 'again' && rankAnswer(mySeat.value)) || rank.value.lists[mySeat.value].slice();
    }, { immediate: true });
    const theirs = computed(() => (rank.value && rank.value.lists && mySeat.value ? rank.value.lists[other(mySeat.value)] : []));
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
    onMounted(() => { window.addEventListener('keydown', onKey); resume(); });
    onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); clearInterval(tick); });

    return {
      screen, error, busyText, code, name, joinCode, pin, confirming, sending, st, locked, seats, nameOf, full, mySeat, game, task, options, optionText,
      answers, voters, allIn, duelSide, secondsLeft, menu, anyLeft, total, perGame, duels, verdict, createRoom, openLocked, join, leave, play, next,
      restartGame, startClock, judge, toMenu, toScore, free, freeTv, endRoom, resetScore, shortUrl, qrSvg, fullscreen, myAnswer, myTurn, answer, other,
      rank, rankDone, rankStatus, sim, simBefore, fightLeft, did, links, isHot, movedText, ranked, twist, fight, endFight, cancelTwist,
      placed, slots, current, place, swapPick, swapTo, preview, tapSwap, sendSwap, draft, moveDraft, sendDraft,
      cleanCode: S.cleanCode
    };
  }
}).mount('#app');

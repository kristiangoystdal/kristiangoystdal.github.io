// KB.app — Kortbok application logic. Classic script, depends on KB.csv (js/csv.js).
// All persistence goes through mutate()/replaceState() so storage can be swapped later.
(function () {
	"use strict";

	window.KB = window.KB || {};

	const STORAGE_KEY = "kortbok.v1";
	const TOKEN_KEY = "kortbok-gh-token";
	const GIST_ID_KEY = "kortbok-gist-id";
	const GIST_UPDATED_KEY = "kortbok-gist-updated-at";
	const AUTO_SYNC_KEY = "kortbok-gist-autosync";
	const GIST_DIRTY_KEY = "kortbok-gist-dirty";
	const GIST_FILENAME = "kortbok-data.json";
	const AUTO_GIST_DELAY_MS = 2500;
	const AUTO_PULL_MIN_INTERVAL_MS = 30000;
	const PLATFORMS = ["Finn", "Facebook", "Vipps / lokalt", "Cardmarket", "Annet"];

	let storageOk = true;
	let state = loadState();
	let selectedIds = new Set();
	let collectionPageSize = 100;
	let lastParsed = null; // { rows, meta } from the last CSV picked for import
	let editingCardId = null; // card id being edited in the card dialog, or null when adding
	let autoGistTimer = null; // debounce handle for scheduleAutoGistPush
	let lastAutoPullAt = 0; // throttles autoPullFromGist on tab refocus
	let toastTimer = null;

	// TCGdex "Legg til kort" search dialog state.
	let findResults = []; // brief search results for the current query
	let findShowCount = 30;
	let findLoadedDetailIds = new Set(); // tcgIds whose detail (set/rarity) is loaded or loading
	let findSearchController = null; // AbortController for the in-flight search
	let findDebounceTimer = null;
	let findSelectedDetail = null; // full TCGdex detail for the chosen card
	let findLastQuery = null; // { name, no } of the last search, for retry

	// "Nytt salg" dialog state.
	let newSaleItems = []; // draft rows: { rowId, id, pf, set, name, no, rarity, variant, cond, added, qty, price, soldPrice, fromCollection, removeFromCollection }
	let editingSaleId = null; // sale id being edited via the new-sale dialog, or null when adding
	let editingSaleShipping = null; // shipping carried through from an edited sale (no UI control for it anymore)
	let editingManualSaleId = null; // sale id being edited via the no-card manual dialog, or null when adding
	let editingPurchaseId = null; // purchase id being edited in the purchase dialog, or null when adding

	// ---------- storage ----------

	function defaultState() {
		return {
			cards: [],
			sales: [],
			meta: { lastImport: null, lastBackup: null, priceDate: null },
			priceHistory: [],
			purchases: [],
		};
	}

	function isValidState(obj) {
		return (
			obj &&
			typeof obj === "object" &&
			Array.isArray(obj.cards) &&
			Array.isArray(obj.sales)
		);
	}

	function loadState() {
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (!raw) return defaultState();
			const parsed = JSON.parse(raw);
			if (!isValidState(parsed)) return defaultState();
			parsed.meta = parsed.meta || {};
			parsed.meta.lastImport = parsed.meta.lastImport || null;
			parsed.meta.lastBackup = parsed.meta.lastBackup || null;
			parsed.meta.priceDate = parsed.meta.priceDate || null;
			parsed.priceHistory = Array.isArray(parsed.priceHistory) ? parsed.priceHistory : [];
			parsed.purchases = Array.isArray(parsed.purchases) ? parsed.purchases : [];
			return parsed;
		} catch (err) {
			console.error("Kortbok: could not load state", err);
			return defaultState();
		}
	}

	function saveState() {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
			storageOk = true;
		} catch (err) {
			console.error("Kortbok: could not save state", err);
			storageOk = false;
			showWarning(
				"Kunne ikke lagre i denne nettleseren. Endringene dine kan gå tapt ved reload.",
			);
		}
	}

	function mutate(fn) {
		fn(state);
		saveState();
		markGistDirty(true);
		renderAll();
		scheduleAutoGistPush();
	}

	function replaceState(obj) {
		// Backups/Gists from before the purchase log have no `purchases`.
		obj.purchases = Array.isArray(obj.purchases) ? obj.purchases : [];
		state = obj;
		saveState();
		markGistDirty(true); // a Gist pull clears this right after
		selectedIds = new Set();
		renderAll();
	}

	function uid() {
		return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
	}

	// ---------- helpers ----------

	// Identifies "the same physical card" regardless of set naming or portfolio —
	// used for TCGdex duplicate detection and for import matching cards that were
	// added manually (whose set name may not match the CSV's spelling of it).
	function cardSoftKey(c) {
		return `${c.name}|${c.no}|${c.variant}`.toLowerCase();
	}

	function escapeHTML(str) {
		return String(str).replace(
			/[&<>"']/g,
			(c) =>
				({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
					c
				],
		);
	}

	const fmtInt = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 0 });
	const fmt2 = new Intl.NumberFormat("nb-NO", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
	const dateFmt = new Intl.DateTimeFormat("nb-NO", {
		day: "numeric",
		month: "short",
		year: "numeric",
	});

	function fmtMoney0(n) {
		return `${fmtInt.format(Math.round(n || 0))} kr`;
	}
	function fmtMoney2(n) {
		return `${fmt2.format(n || 0)} kr`;
	}
	function round2(n) {
		return n == null ? n : Math.round(n * 100) / 100;
	}
	function fmtDate(d) {
		if (!d) return "–";
		const dt = new Date(d);
		if (isNaN(dt.getTime())) return "–";
		return dateFmt.format(dt);
	}
	function todayLocalISO() {
		const d = new Date();
		const tz = d.getTimezoneOffset() * 60000;
		return new Date(d.getTime() - tz).toISOString().slice(0, 10);
	}
	function gainClass(n) {
		return n > 0 ? "gain" : n < 0 ? "loss" : "";
	}

	function showWarning(msg) {
		const el = document.getElementById("warningBanner");
		el.textContent = msg;
		el.classList.remove("hidden");
	}
	function clearWarning() {
		document.getElementById("warningBanner").classList.add("hidden");
	}
	function showToast(msg) {
		const el = document.getElementById("toast");
		el.textContent = msg;
		el.classList.remove("hidden");
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => el.classList.add("hidden"), 4000);
	}

	// ---------- derived data ----------

	function cardValue(c) {
		return (c.price || 0) * c.qty;
	}

	// ---------- kostpris ----------
	// `cost` is per card in NOK and optional: a number (0 included) is known,
	// missing/null is unknown and left out of every cost figure.

	function hasCost(x) {
		return typeof x.cost === "number" && !isNaN(x.cost);
	}

	function cardGain(c) {
		return hasCost(c) ? ((c.price || 0) - c.cost) * c.qty : null;
	}

	function collectionCostTotals() {
		let cost = 0,
			value = 0,
			known = 0,
			total = 0;
		ovData().cards.forEach((c) => {
			if (c.pf === OLD_PF) return; // gamle kort kostet ingenting: utenfor kostprisregnskapet
			total += c.qty;
			if (!hasCost(c)) return;
			known += c.qty;
			cost += c.cost * c.qty;
			value += cardValue(c);
		});
		return { cost, value, gain: value - cost, known, total };
	}

	// Sold amount minus cost, over the items in a sale whose cost is known.
	// Older sales have no per-item soldPrice; their total is split by market value.
	function saleCostResult(s) {
		const market = saleMarketRevenue(s);
		const units = s.items.reduce((n, i) => n + i.qty, 0);
		let profit = 0,
			cost = 0,
			known = 0;
		s.items.forEach((i) => {
			if (i.pf === OLD_PF || !hasCost(i)) return;
			let sold;
			if (i.soldPrice != null) sold = i.soldPrice * i.qty;
			else if (market > 0) sold = (s.price * (i.price || 0) * i.qty) / market;
			else sold = units ? (s.price * i.qty) / units : 0;
			known += i.qty;
			cost += i.cost * i.qty;
			profit += sold - i.cost * i.qty;
		});
		const counted = s.items.reduce((n, i) => n + (i.pf === OLD_PF ? 0 : i.qty), 0);
		return { profit, cost, known, total: counted };
	}

	function salesCostTotals() {
		const t = { profit: 0, cost: 0, known: 0, total: 0 };
		ovData().sales.filter(isSoldSale).forEach((s) => {
			const r = saleCostResult(s);
			t.profit += r.profit;
			t.cost += r.cost;
			t.known += r.known;
			t.total += r.total;
		});
		return t;
	}

	// Copies costs from a Collectr CSV or a JSON backup onto the current data.
	// Nothing but `cost` is touched.
	function planCostImport(source) {
		const byId = new Map();
		(source.cards || []).forEach((c) => {
			if (hasCost(c)) byId.set(c.id, c.cost);
		});
		const cards = state.cards
			.filter((c) => byId.has(c.id) && byId.get(c.id) !== c.cost)
			.map((c) => [c.id, byId.get(c.id)]);
		const saleItems = [];
		const salesById = new Map((source.sales || []).map((s) => [s.id, s]));
		state.sales.forEach((s) => {
			const other = salesById.get(s.id);
			if (!other) return;
			s.items.forEach((item, n) => {
				const match =
					other.items[n] && other.items[n].id === item.id
						? other.items[n]
						: other.items.find((x) => x.id === item.id);
				if (match && hasCost(match) && match.cost !== item.cost)
					saleItems.push([s.id, n, match.cost]);
			});
		});
		return { cards, saleItems };
	}

	function applyCostImport(s, plan) {
		const byId = new Map(plan.cards);
		s.cards.forEach((c) => {
			if (byId.has(c.id)) c.cost = byId.get(c.id);
		});
		plan.saleItems.forEach(([saleId, n, cost]) => {
			const sale = s.sales.find((x) => x.id === saleId);
			if (sale && sale.items[n]) sale.items[n].cost = cost;
		});
	}

	// How sold cards did against their market price when sold. `total` weighs by
	// value; `median` is the typical card, which a few cheap ones can't skew.
	// Cards without a market price are left out.
	function soldVsMarket() {
		const pcts = [];
		let sold = 0,
			market = 0;
		ovData()
			.sales.filter(isSoldSale)
			.forEach((s) => {
				const saleMarket = saleMarketRevenue(s);
				s.items.forEach((i) => {
					if (!(i.price > 0)) return;
					const each = i.soldPrice ?? (s.price * i.price) / saleMarket;
					sold += each * i.qty;
					market += i.price * i.qty;
					for (let n = 0; n < i.qty; n++) pcts.push((each / i.price - 1) * 100);
				});
			});
		if (!pcts.length) return null;
		pcts.sort((a, b) => a - b);
		const mid = Math.floor(pcts.length / 2);
		const median = pcts.length % 2 ? pcts[mid] : (pcts[mid - 1] + pcts[mid]) / 2;
		return { total: (sold / market - 1) * 100, median, count: pcts.length };
	}

	function renderMarketPct() {
		const r = soldVsMarket();
		const fmt = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(Math.round(n))} %`;
		const el = document.getElementById("statMarketPct");
		el.textContent = r ? fmt(r.total) : "–";
		el.className = `stat-value ${r ? gainClass(Math.round(r.total)) : ""}`;
		document.getElementById("statMarketPctNote").textContent = r
			? `Typisk kort ${fmt(r.median)} · ${r.count} solgte kort`
			: "Ingen solgte kort med markedspris";
	}

	// ---------- Tjent inn ----------

	function renderBreakeven() {
		const st = salesTotals();
		const value = collectionTotals().value;
		const spent = purchasesTotal();
		const box = document.getElementById("breakeven");
		box.classList.toggle("hidden", !(spent > 0));
		if (!(spent > 0)) return;
		const earned = st.revenue + value;
		const pct = (earned / spent) * 100;
		const soldW = Math.min(100, (st.revenue / spent) * 100);
		const valueW = Math.max(0, Math.min(100 - soldW, (value / spent) * 100));
		document.getElementById("breakevenPct").textContent = `${Math.round(pct)} %`;
		document.getElementById("breakevenSold").style.width = `${soldW}%`;
		document.getElementById("breakevenValue").style.width = `${valueW}%`;
		document.getElementById("breakevenSoldTxt").textContent = fmtMoney0(st.revenue);
		document.getElementById("breakevenValueTxt").textContent = fmtMoney0(value);
		document.getElementById("breakevenLeft").textContent =
			earned >= spent
				? `${fmtMoney0(earned - spent)} over break-even`
				: `${fmtMoney0(spent - earned)} igjen til break-even`;
	}

	// ---------- Prisendringer ----------

	let moverDays = 30; // 1 = previous import, 0 = oldest stored snapshot

	function renderMovers() {
		const panel = document.getElementById("moversPanel");
		const history = state.priceHistory || [];
		if (history.length < 2) {
			panel.innerHTML = `<p class="muted">Trenger minst to importer for å se prisendringer.</p>`;
			return;
		}
		const latest = history[history.length - 1];
		let base = history[history.length - 2];
		if (moverDays === 0) base = history[0];
		else if (moverDays > 1) {
			const cutoff = new Date(latest.date).getTime() - moverDays * 86400000;
			base = history[0];
			history.forEach((h) => {
				if (new Date(h.date).getTime() <= cutoff) base = h;
			});
			if (base === latest) base = history[history.length - 2];
		}
		const moves = [];
		let total = 0;
		ovData().cards.forEach((c) => {
			const before = base.prices[c.id];
			if (before == null || !(c.price >= 0)) return;
			const diff = (c.price - before) * c.qty;
			total += diff;
			if (Math.abs(diff) >= 0.5) moves.push({ c, diff, before });
		});
		moves.sort((x, y) => y.diff - x.diff);
		const list = (items) =>
			items.length
				? items
						.map(
							({ c, diff, before }) => `
				<div class="mini-sale">
					<span class="mini-sale-title">${escapeHTML(c.name)} <span class="muted">#${escapeHTML(c.no)}${c.qty > 1 ? ` ×${c.qty}` : ""}</span></span>
					<span class="mini-sale-date">${fmtMoney0(before)} → ${fmtMoney0(c.price)}</span>
					<span class="mini-sale-price ${gainClass(diff)}">${diff > 0 ? "+" : ""}${fmtMoney0(diff)}</span>
				</div>`,
						)
						.join("")
				: `<p class="muted">Ingen.</p>`;
		panel.innerHTML = `
			<div class="mover-total">Samlingens verdi siden ${fmtDate(base.date)}: <b class="${gainClass(Math.round(total))}">${total > 0 ? "+" : ""}${fmtMoney0(total)}</b></div>
			<div class="mover-cols">
				<div><div class="stat-label">Størst oppgang</div>${list(moves.filter((m) => m.diff > 0).slice(0, 5))}</div>
				<div><div class="stat-label">Størst nedgang</div>${list(moves.filter((m) => m.diff < 0).slice(-5).reverse())}</div>
			</div>`;
	}

	// ---------- 30th Celebration: pakker mot utbytte ----------

	function isThirtieth(x) {
		return /30th Celebration/i.test(x.set || "") || /\(30th Celebration\)/i.test(x.name || "");
	}

	// ---------- mål (fremdrift) ----------
	// Targets live in their own localStorage key, so the kortbok.v1 data model is untouched.
	const GOALS_KEY = "kortbok-goals";
	const GOALS = [
		{ key: "t30", title: "30th Celebration", test: (c) => c.set === "30th Celebration", def: 161 },
		{ key: "t30c", title: "30th Celebration: Classic Collection", test: (c) => c.set === "30th Celebration: Classic Collection", def: 30 },
		{ key: "pip", title: "Piplup, alle varianter", test: (c) => /^piplup\b/i.test(c.name), def: 0 },
		{ key: "fp", title: "First Partner", test: (c) => /first partner/i.test(c.set + " " + c.rarity), def: 0 },
	];

	function goalTargets() {
		try {
			return JSON.parse(localStorage.getItem(GOALS_KEY) || "{}") || {};
		} catch (e) {
			return {};
		}
	}

	function renderGoals() {
		const panel = document.getElementById("goalsPanel");
		if (!panel) return;
		const targets = goalTargets();
		const rows = [];
		GOALS.forEach((g) => {
			const cards = state.cards.filter(g.test);
			const target = typeof targets[g.key] === "number" ? targets[g.key] : g.def;
			if (!cards.length && !target) return;
			const unique = new Set(cards.map((c) => [c.set, c.no, c.variant].join("|").toLowerCase())).size;
			const value = cards.reduce((n, c) => n + cardValue(c), 0);
			const pct = target ? Math.min(100, Math.round((unique / target) * 100)) : 0;
			rows.push(`
				<div class="goal-row">
					<div class="goal-head"><span>${escapeHTML(g.title)}</span><strong>${unique}${target ? ` / ${target}` : ""} ${target ? `· ${pct} %` : "unike kort"}</strong></div>
					${target ? `<div class="goal-bar"><i style="width:${pct}%"></i></div>` : ""}
					<div class="goal-foot"><span>Verdi ${fmtMoney0(value)}${target && unique < target ? ` · ${target - unique} igjen` : ""}</span><button type="button" class="btn-sm goal-edit" data-key="${g.key}">${target ? "Endre mål" : "Sett mål"}</button></div>
				</div>`);
		});
		panel.innerHTML = rows.length
			? rows.join("")
			: '<div class="muted">Ingen mål å vise ennå.</div>';
	}

	function initGoals() {
		document.getElementById("goalsPanel").addEventListener("click", (e) => {
			const b = e.target.closest(".goal-edit");
			if (!b) return;
			const g = GOALS.find((x) => x.key === b.dataset.key);
			const cur = goalTargets()[g.key];
			const v = window.prompt(`Antall unike kort i målet «${g.title}»`, cur != null ? cur : g.def || "");
			if (v === null) return;
			const n = parseInt(v, 10);
			if (isNaN(n) || n < 0) return;
			const t = goalTargets();
			t[g.key] = n;
			localStorage.setItem(GOALS_KEY, JSON.stringify(t));
			renderGoals();
		});
	}

	// ---------- kortbilde ----------
	// Looks the card up on TCGdex on demand (name + number, set name to disambiguate).
	const imgCache = new Map();

	function findCardImage(c) {
		if (imgCache.has(c.id)) return imgCache.get(c.id);
		const num = String(c.no).split("/")[0].replace(/^0+/, "") || "0";
		const setName = String(c.set || "").toLowerCase();
		const p = window.KB.tcgdex.searchCards(c.name).then((rows) => {
			const cand = rows.filter(
				(r) => r.image && String(r.localId).replace(/^0+/, "") === num,
			);
			if (cand.length <= 1) return cand[0] || null;
			return Promise.all(
				cand.slice(0, 8).map((r) => window.KB.tcgdex.getCardDetail(r.id).catch(() => null)),
			).then((det) => {
				const hit = det.find((d) => d && d.set && String(d.set.name || "").toLowerCase() === setName)
					|| det.find((d) => d && d.set && (setName.includes(String(d.set.name || "").toLowerCase()) || String(d.set.name || "").toLowerCase().includes(setName)));
				return hit ? cand.find((r) => r.id === hit.id) : cand[0];
			});
		});
		imgCache.set(c.id, p);
		p.catch(() => imgCache.delete(c.id));
		return p;
	}

	function showCardImage(id) {
		const c = state.cards.find((x) => x.id === id);
		if (!c) return;
		const dlg = document.getElementById("cardImgDialog");
		document.getElementById("cardImgTitle").textContent = `${c.name} · ${c.set} #${c.no}`;
		const box = document.getElementById("cardImgBox");
		box.textContent = "Henter bilde …";
		if (!dlg.open) dlg.showModal();
		findCardImage(c).then(
			(r) => {
				if (!dlg.open) return;
				if (!r) {
					box.textContent = "Fant ikke bilde for dette kortet.";
					return;
				}
				const img = new Image();
				img.alt = c.name;
				img.onload = () => {
					box.textContent = "";
					box.appendChild(img);
				};
				img.onerror = () => {
					box.textContent = "Kunne ikke laste bildet.";
				};
				img.src = `${r.image}/high.webp`;
			},
			() => {
				box.textContent = "Kunne ikke hente bilde (ingen nett?).";
			},
		);
	}

	function initCardImages() {
		document.getElementById("collectionBody").addEventListener("click", (e) => {
			const n = e.target.closest(".card-img-link");
			if (n) showCardImage(n.dataset.id);
		});
		document.getElementById("cardImgClose").addEventListener("click", () => {
			document.getElementById("cardImgDialog").close();
		});
	}

	// Everything bought in 30th Celebration packs (cards still owned and cards
	// sold), only counting cards with a known cost.
	function renderPackResult() {
		const panel = document.getElementById("packPanel");
		const d = ovData();
		let ownQty = 0,
			ownCost = 0,
			ownValue = 0,
			soldQty = 0,
			soldCost = 0,
			soldFor = 0;
		d.cards.forEach((c) => {
			if (!isThirtieth(c) || !(hasCost(c) && c.cost > 0)) return;
			ownQty += c.qty;
			ownCost += c.cost * c.qty;
			ownValue += cardValue(c);
		});
		d.sales.filter(isSoldSale).forEach((s) => {
			const market = saleMarketRevenue(s);
			const units = s.items.reduce((n, i) => n + i.qty, 0);
			s.items.forEach((i) => {
				if (!isThirtieth(i) || !(hasCost(i) && i.cost > 0)) return;
				const sold =
					i.soldPrice != null
						? i.soldPrice * i.qty
						: market > 0
							? (s.price * (i.price || 0) * i.qty) / market
							: units
								? (s.price * i.qty) / units
								: 0;
				soldQty += i.qty;
				soldCost += i.cost * i.qty;
				soldFor += sold;
			});
		});
		const qty = ownQty + soldQty;
		if (!qty) {
			panel.innerHTML = `<p class="muted">Ingen 30th Celebration-kort med kostpris.</p>`;
			return;
		}
		const cost = ownCost + soldCost;
		const back = ownValue + soldFor;
		const result = back - cost;
		const box = (label, val, note, cls = "") =>
			`<div><div class="stat-label">${label}</div><div class="stat-value-sm ${cls}">${val}</div><div class="stat-note">${note}</div></div>`;
		panel.innerHTML = `<div class="pack-grid">
			${box("Betalt", fmtMoney0(cost), `${qty} kort · ${fmtMoney2(cost / qty)} per kort`)}
			${box("Tilbake", fmtMoney0(back), `${fmtMoney0(soldFor)} solgt + ${fmtMoney0(ownValue)} igjen`)}
			${box("Utbytte", `${Math.round((back / cost) * 100)} %`, "av det du betalte")}
			${box("Resultat", `${result > 0 ? "+" : ""}${fmtMoney0(result)}`, `${fmtMoney2(back / qty)} verdi per kort`, gainClass(Math.round(result)))}
		</div>`;
	}

	// ---------- flere innsikter ----------

	// What one sold item fetched: its own soldPrice, or its share of the sale total.
	function soldAmount(s, i) {
		if (i.soldPrice != null) return i.soldPrice * i.qty;
		const market = saleMarketRevenue(s);
		const units = s.items.reduce((n, x) => n + x.qty, 0);
		if (market > 0) return (s.price * (i.price || 0) * i.qty) / market;
		return units ? (s.price * i.qty) / units : 0;
	}

	function emptyNote(msg) {
		return `<p class="muted">${msg}</p>`;
	}

	// Samlingens verdi over tid: today's holdings priced at each stored import.
	function renderValueHistory() {
		const panel = document.getElementById("valueHistPanel");
		const hist = state.priceHistory || [];
		const cards = ovData().cards;
		const pts = hist
			.map((h) => {
				let v = 0,
					hit = 0;
				cards.forEach((c) => {
					const p = h.prices[c.id];
					if (p != null) {
						v += p * c.qty;
						hit += c.qty;
					}
				});
				return { date: h.date, v, hit };
			})
			.filter((p) => p.hit > 0);
		if (pts.length < 2) {
			panel.innerHTML = emptyNote("Trenger minst to importer for å tegne verdien over tid.");
			return;
		}
		const W = Math.max(280, CHART_W),
			H = 150,
			pad = 8;
		const min = Math.min(...pts.map((p) => p.v)),
			max = Math.max(...pts.map((p) => p.v));
		const span = max - min || 1;
		const xy = pts.map((p, i) => [
			pad + (i / (pts.length - 1)) * (W - 2 * pad),
			H - pad - ((p.v - min) / span) * (H - 2 * pad),
		]);
		const first = pts[0],
			last = pts[pts.length - 1];
		const diff = last.v - first.v;
		panel.innerHTML = `
			<div class="mover-total">Verdien av dagens samling, priset på hver import: <b class="${gainClass(Math.round(diff))}">${diff > 0 ? "+" : ""}${fmtMoney0(diff)}</b> siden ${fmtDate(first.date)}</div>
			<svg viewBox="0 0 ${W} ${H}" class="hist-svg" role="img" aria-label="Samlingens verdi over tid">
				<polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${xy.map((p) => p.join(",")).join(" ")}"/>
				${xy.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--accent)"><title>${fmtDate(pts[i].date)}: ${fmtMoney0(pts[i].v)}</title></circle>`).join("")}
			</svg>
			<div class="hist-axis"><span>${fmtDate(first.date)} · ${fmtMoney0(first.v)}</span><span>${fmtDate(last.date)} · ${fmtMoney0(last.v)}</span></div>`;
	}

	// Salgsmål: how much is left to sell to break even, and how long at the current pace.
	function renderSellGoal() {
		const panel = document.getElementById("sellGoalPanel");
		const spent = purchasesTotal();
		if (!(spent > 0)) {
			panel.innerHTML = emptyNote("Legg inn kjøp for å se salgsmål.");
			return;
		}
		const sold = ovData().sales.filter(isSoldSale);
		const revenue = sold.reduce((n, s) => n + s.price, 0);
		const left = spent - revenue;
		const value = collectionTotals().value;
		const now = Date.now();
		const since = (days) =>
			sold
				.filter((s) => now - new Date(s.date).getTime() <= days * 86400000)
				.reduce((n, s) => n + s.price, 0);
		const last30 = since(30);
		const perWeek = (last30 / 30) * 7;
		const box = (label, val, note, cls = "") =>
			`<div><div class="stat-label">${label}</div><div class="stat-value-sm ${cls}">${val}</div><div class="stat-note">${note}</div></div>`;
		let eta = "–",
			etaNote = "Ingen salg siste 30 dager";
		if (left <= 0) {
			eta = "Nådd";
			etaNote = "Salgene dekker alt du har brukt";
		} else if (perWeek > 0) {
			const weeks = left / perWeek;
			eta = weeks < 9 ? `${Math.ceil(weeks)} uker` : `${Math.ceil(weeks / 4.345)} mnd`;
			etaNote = `med dagens tempo (${fmtMoney0(perWeek)} i uka)`;
		}
		const cover = left > 0 ? Math.min(999, Math.round((value / left) * 100)) : 100;
		panel.innerHTML = `<div class="pack-grid">
			${box("Igjen å selge", left > 0 ? fmtMoney0(left) : "0 kr", `${fmtMoney0(revenue)} av ${fmtMoney0(spent)} solgt`)}
			${box("Solgt siste 30 dager", fmtMoney0(last30), "tempo for salg")}
			${box("Tid til break-even", eta, etaNote)}
			${box("Samlingen dekker", `${cover} %`, `${fmtMoney0(value)} i verdi mot ${fmtMoney0(Math.max(left, 0))} igjen`)}
		</div>`;
	}

	// Utbytte per produkt: pack purchases matched to the 30th Celebration cards
	// added from the purchase date until the next one. Rough, so labelled as such.
	function renderProductYield() {
		const panel = document.getElementById("productPanel");
		const d = ovData();
		const packs = state.purchases
			.filter((p) => /\b(ETB|bundle)\b/i.test(p.note || "") && /30th/i.test(p.note || ""))
			.sort((a, b) => a.date.localeCompare(b.date));
		const calendar = state.purchases.find((p) => /julekalender/i.test(p.note || ""));
		const groups = packs.map((p) => ({ p, qty: 0, own: 0, sold: 0 }));
		const cal = { qty: 0, own: 0, sold: 0 };
		const calCost = calendar ? calendar.amount / 24 : 0;
		const slot = (x) => {
			if (calendar && hasCost(x) && Math.abs(x.cost - calCost) < 0.1 && (x.added || "") >= "2026-12-01")
				return cal;
			if (!isThirtieth(x)) return null;
			let g = null;
			groups.forEach((gr) => {
				if (gr.p.date <= (x.added || "")) g = gr;
			});
			return g;
		};
		d.cards.forEach((c) => {
			const g = slot(c);
			if (!g) return;
			g.qty += c.qty;
			g.own += cardValue(c);
		});
		d.sales.filter(isSoldSale).forEach((s) =>
			s.items.forEach((i) => {
				const g = slot(i);
				if (!g) return;
				g.qty += i.qty;
				g.sold += soldAmount(s, i);
			}),
		);
		const rows = groups.map((g) => ({
			name: g.p.note.replace(/\s*\(.*?\)\s*$/, "") + ` · ${fmtDate(g.p.date)}`,
			paid: g.p.amount,
			...g,
		}));
		if (calendar) rows.push({ name: "Julekalender (åpnede luker)", paid: cal.qty * calCost, ...cal });
		const used = rows.filter((r) => r.qty > 0);
		if (!used.length) {
			panel.innerHTML = emptyNote("Fant ingen kjøp å knytte til kort ennå.");
			return;
		}
		panel.innerHTML =
			`<div class="table-scroll"><table class="data-table"><thead><tr><th>Produkt</th><th class="r">Betalt</th><th class="r">Tilbake</th><th class="r">Utbytte</th></tr></thead><tbody>` +
			used
				.map((r) => {
					const back = r.own + r.sold;
					const pct = r.paid > 0 ? Math.round((back / r.paid) * 100) : 0;
					return `<tr><td><div class="cell-name">${escapeHTML(r.name)}</div><div class="cell-sub">${r.qty} kort</div></td><td class="r num">${fmtMoney0(r.paid)}</td><td class="r num">${fmtMoney0(back)}</td><td class="r num ${gainClass(pct - 100)}">${pct} %</td></tr>`;
				})
				.join("") +
			`</tbody></table></div><p class="muted">Anslått: 30th-kort knyttes til siste pakkekjøp før kortet ble lagt til. Julekalenderen regnes per åpnet luke.</p>`;
	}

	// Salgskandidater: biggest gain against cost, plus how much bulk could go as bunches.
	function renderSellCandidates() {
		const panel = document.getElementById("candPanel");
		const d = ovData();
		const list = d.cards
			.filter((c) => hasCost(c) && c.cost > 0 && c.pf !== OLD_PF)
			.map((c) => ({ c, gain: cardGain(c), pct: c.cost > 0 ? ((c.price - c.cost) / c.cost) * 100 : 0 }))
			.filter((x) => x.gain > 0 && x.c.price >= 15)
			.sort((a, b) => b.gain - a.gain)
			.slice(0, 8);
		const bulk = d.cards.filter((c) => c.pf === "Bulk" && cardValue(c) / c.qty < 5);
		const bulkQty = bulk.reduce((n, c) => n + c.qty, 0);
		const bulkVal = bulk.reduce((n, c) => n + cardValue(c), 0);
		const old = state.cards.filter((c) => c.pf === OLD_PF);
		const oldVal = old.reduce((n, c) => n + cardValue(c), 0);
		const rows = list
			.map(
				({ c, gain, pct }) => `
			<div class="mini-sale">
				<span class="mini-sale-title">${escapeHTML(c.name)} <span class="muted">#${escapeHTML(c.no)}${c.qty > 1 ? ` ×${c.qty}` : ""}</span></span>
				<span class="mini-sale-date">${fmtMoney0(c.cost)} → ${fmtMoney0(c.price)}</span>
				<span class="mini-sale-price ${gainClass(gain)}">+${fmtMoney0(gain)} (${Math.round(pct)} %)</span>
			</div>`,
			)
			.join("");
		panel.innerHTML =
			(rows || emptyNote("Ingen kort over 15 kr med gevinst mot kostpris.")) +
			`<div class="cand-foot">
				<div><div class="stat-label">Bulk i bunker</div><div class="stat-value-sm">${bulkQty} kort</div><div class="stat-note">verdt ${fmtMoney0(bulkVal)} samlet (under 5 kr per kort)</div></div>
				${old.length ? `<div><div class="stat-label">Gamle kort</div><div class="stat-value-sm">${old.reduce((n, c) => n + c.qty, 0)} kort</div><div class="stat-note">verdt ${fmtMoney0(oldVal)}, ingen kostpris</div></div>` : ""}
			</div>`;
	}

	// Konsentrasjon: how much of the value sits in the top cards.
	function renderConcentration() {
		const panel = document.getElementById("concPanel");
		const cards = ovData().cards.map((c) => ({ c, v: cardValue(c) })).sort((a, b) => b.v - a.v);
		const total = cards.reduce((n, x) => n + x.v, 0);
		if (!(total > 0)) {
			panel.innerHTML = emptyNote("Ingen verdi i samlingen.");
			return;
		}
		const share = (n) => Math.round((cards.slice(0, n).reduce((s, x) => s + x.v, 0) / total) * 100);
		const stat = (label, n) =>
			`<div><div class="stat-label">${label}</div><div class="stat-value-sm">${share(n)} %</div></div>`;
		const top = cards.slice(0, 10);
		const maxV = top[0].v || 1;
		panel.innerHTML =
			`<div class="pack-grid">${stat("Dyreste kort", 1)}${stat("Topp 5", 5)}${stat("Topp 10", 10)}${stat("Topp 25", 25)}</div>` +
			top
				.map(
					({ c, v }) => `
			<div class="conc-row">
				<div class="conc-head"><span>${escapeHTML(c.name)} <span class="muted">#${escapeHTML(c.no)}${c.qty > 1 ? ` ×${c.qty}` : ""}</span></span><b>${fmtMoney0(v)} · ${((v / total) * 100).toFixed(1)} %</b></div>
				<div class="goal-bar"><i style="width:${Math.max(2, (v / maxV) * 100)}%"></i></div>
			</div>`,
				)
				.join("");
	}

	// Beste og verste trekk: biggest and smallest result per card against its cost.
	function renderPulls() {
		const panel = document.getElementById("pullsPanel");
		const d = ovData();
		const items = [];
		d.cards.forEach((c) => {
			if (hasCost(c) && c.cost > 0 && c.pf !== OLD_PF)
				items.push({ x: c, now: c.price || 0, diff: ((c.price || 0) - c.cost) * c.qty, tag: "" });
		});
		d.sales.filter(isSoldSale).forEach((s) =>
			s.items.forEach((i) => {
				if (hasCost(i) && i.cost > 0 && i.pf !== OLD_PF)
					items.push({ x: i, now: soldAmount(s, i) / (i.qty || 1), diff: soldAmount(s, i) - i.cost * i.qty, tag: "solgt" });
			}),
		);
		if (!items.length) {
			panel.innerHTML = emptyNote("Trenger kort med kostpris.");
			return;
		}
		items.sort((a, b) => b.diff - a.diff);
		const list = (arr) =>
			arr
				.map(
					({ x, now, diff, tag }) => `
			<div class="mini-sale">
				<span class="mini-sale-title">${escapeHTML(x.name)} <span class="muted">#${escapeHTML(x.no)}${tag ? " · " + tag : ""}</span></span>
				<span class="mini-sale-date">${fmtMoney0(x.cost)} → ${fmtMoney0(now)}</span>
				<span class="mini-sale-price ${gainClass(Math.round(diff))}">${diff > 0 ? "+" : ""}${fmtMoney0(diff)}</span>
			</div>`,
				)
				.join("");
		panel.innerHTML = `<div class="mover-cols">
			<div><div class="stat-label">Beste</div>${list(items.slice(0, 5))}</div>
			<div><div class="stat-label">Svakeste</div>${list(items.slice(-5).reverse())}</div>
		</div><p class="muted">Kostprisen per kort er delvis fordelt fra samlekjøp, så tallene er veiledende.</p>`;
	}

	function renderInnsikt() {
		renderSellGoal();
		renderValueHistory();
		renderSellCandidates();
		renderConcentration();
		renderProductYield();
		renderPulls();
	}

	function initMoverButtons() {
		document.querySelectorAll(".mover-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				moverDays = Number(btn.dataset.days);
				document
					.querySelectorAll(".mover-btn")
					.forEach((b) => b.classList.toggle("active", b === btn));
				renderMovers();
			});
		});
	}

	function renderCostOverview() {
		const ct = collectionCostTotals();
		const sc = salesCostTotals();
		const money = (id, n, colored) => {
			const el = document.getElementById(id);
			el.textContent = fmtMoney0(n);
			if (colored) el.className = `stat-value ${gainClass(Math.round(n))}`;
		};
		const pct = (g, c) => (c > 0 ? ` (${g >= 0 ? "+" : ""}${Math.round((g / c) * 100)} %)` : "");
		money("statCost", ct.cost);
		document.getElementById("statCostNote").textContent =
			`Kjent for ${ct.known} av ${ct.total} kort`;
		money("statUnrealized", ct.gain, true);
		document.getElementById("statUnrealizedNote").textContent =
			`Verdi minus kostpris${pct(ct.gain, ct.cost)}`;
		money("statRealized", sc.profit, true);
		document.getElementById("statRealizedNote").textContent =
			`Salgspris minus kostpris${pct(sc.profit, sc.cost)} · ${sc.known} av ${sc.total} solgte kort har kostpris`;
	}

	// ---------- Oversikt: "Uten gamle kort" ----------

	const OLD_PF = "Gamle kort";
	const HIDE_OLD_KEY = "kortbok-hide-old";
	let hideOld = false;
	try {
		hideOld = localStorage.getItem(HIDE_OLD_KEY) === "1";
	} catch (err) {}

	// What Oversikt counts. With the old cards hidden, their rows drop out of
	// the collection and out of sales; a mixed sale keeps the rest's share of
	// the price. Purchases are untouched.
	function ovData() {
		if (!hideOld) return state;
		const sales = [];
		state.sales.forEach((s) => {
			const items = s.items.filter((i) => i.pf !== OLD_PF);
			if (items.length === s.items.length) return sales.push(s);
			if (!items.length) return;
			const weight = (list) =>
				list.reduce((n, i) => n + (i.soldPrice ?? i.price ?? 0) * i.qty, 0);
			const all = weight(s.items);
			sales.push({ ...s, items, price: all > 0 ? (s.price * weight(items)) / all : 0 });
		});
		return { ...state, sales, cards: state.cards.filter((c) => c.pf !== OLD_PF) };
	}

	// ---------- Resultat per portefølje / sett ----------

	let resultGroup = "pf"; // "pf" | "set"
	let resultShowAll = false;
	const RESULT_ROWS = 10;

	function renderResultTable() {
		const groups = new Map();
		ovData().cards.forEach((c) => {
			const key = (resultGroup === "pf" ? c.pf : c.set) || "Uten navn";
			const g = groups.get(key) || { name: key, qty: 0, value: 0, cost: 0, gain: 0, missing: 0 };
			g.qty += c.qty;
			g.value += cardValue(c);
			if (hasCost(c)) {
				g.cost += c.cost * c.qty;
				g.gain += cardGain(c);
			} else g.missing += c.qty;
			groups.set(key, g);
		});
		const rows = [...groups.values()].sort((a, b) => b.value - a.value);
		const shown = resultShowAll ? rows : rows.slice(0, RESULT_ROWS);
		document.getElementById("resultTable").innerHTML =
			`<thead><tr><th>${resultGroup === "pf" ? "Portefølje" : "Sett"}</th><th class="r">Kostpris</th><th class="r">Verdi</th><th class="r">Gevinst</th></tr></thead><tbody>` +
			shown
				.map(
					(g) => `<tr>
				<td><div class="cell-name">${escapeHTML(g.name)}</div><div class="cell-sub">${g.qty} kort${g.missing ? ` · ${g.missing} uten kostpris` : ""}</div></td>
				<td class="r num">${fmtMoney0(g.cost)}</td>
				<td class="r num">${fmtMoney0(g.value)}</td>
				<td class="r num ${gainClass(Math.round(g.gain))}">${g.gain > 0 ? "+" : ""}${fmtMoney0(g.gain)}</td>
			</tr>`,
				)
				.join("") +
			"</tbody>";
		const more = document.getElementById("resultMoreBtn");
		more.classList.toggle("hidden", rows.length <= RESULT_ROWS);
		more.textContent = resultShowAll ? "Vis færre" : `Vis alle (${rows.length})`;
	}

	function initOversiktControls() {
		const chk = document.getElementById("hideOldChk");
		chk.checked = hideOld;
		chk.addEventListener("change", () => {
			hideOld = chk.checked;
			try {
				localStorage.setItem(HIDE_OLD_KEY, hideOld ? "1" : "0");
			} catch (err) {}
			renderOversikt();
		});
		document.querySelectorAll(".result-group-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				resultGroup = btn.dataset.group;
				resultShowAll = false;
				document
					.querySelectorAll(".result-group-btn")
					.forEach((b) => b.classList.toggle("active", b === btn));
				renderResultTable();
			});
		});
		document.getElementById("resultMoreBtn").addEventListener("click", () => {
			resultShowAll = !resultShowAll;
			renderResultTable();
		});
	}

	// Places a chart tooltip next to a point and keeps it inside its panel.
	function placeTooltip(tooltip, wrap, svg, point) {
		const w = wrap.getBoundingClientRect();
		const r = svg.getBoundingClientRect();
		const x = r.left - w.left + (point.x / CHART_W) * r.width;
		const y = r.top - w.top + (point.y / CHART_H) * r.height;
		tooltip.style.left = "0px";
		const tw = tooltip.offsetWidth;
		const th = tooltip.offsetHeight;
		tooltip.style.left = `${Math.max(6, Math.min(x - tw / 2, wrap.clientWidth - tw - 6))}px`;
		tooltip.style.top = `${y - th - 10 < 6 ? y + 12 : y - th - 10}px`;
	}

	function collectionTotals() {
		let value = 0,
			qty = 0;
		ovData().cards.forEach((c) => {
			value += cardValue(c);
			qty += c.qty;
		});
		return { value, qty };
	}

	// A sale is a draft (packed/reserved but not yet confirmed) only when marked
	// so explicitly; missing status (all pre-existing sales) means sold.
	function isSoldSale(s) {
		return s.status !== "draft";
	}

	// Subtracts stock for a sale's collection-sourced, remove-marked items.
	// Caller decides whether this should run (only once a sale is "sold").
	function removeSaleStock(s, sale) {
		sale.items.forEach((item) => {
			if (!item.fromCollection || !item.removeFromCollection) return;
			const card = s.cards.find((c) => c.id === item.id);
			if (!card) return;
			card.qty -= item.qty;
			if (card.qty <= 0) s.cards = s.cards.filter((c) => c.id !== item.id);
		});
	}

	// Reverses removeSaleStock. Legacy items (no fromCollection/
	// removeFromCollection flags) default to true, since they always came from
	// the collection and were always removed under the old "Selg" flow.
	function restoreSaleStock(s, sale) {
		sale.items.forEach((item) => {
			const wasRemoved =
				item.fromCollection !== false && item.removeFromCollection !== false;
			if (!wasRemoved) return;
			const card = s.cards.find((c) => c.id === item.id);
			if (card) {
				card.qty += item.qty;
			} else {
				s.cards.push({
					id: item.id,
					pf: item.pf,
					set: item.set,
					name: item.name,
					no: item.no,
					rarity: item.rarity,
					variant: item.variant,
					cond: item.cond,
					qty: item.qty,
					price: item.price,
					added: item.added,
					...(hasCost(item) ? { cost: item.cost } : {}),
				});
			}
		});
	}

	// Revenue the items in a sale would have fetched at their market-price
	// snapshot. 0 for a manual no-card sale (nothing to compute from).
	function saleMarketRevenue(s) {
		return s.items.reduce((sum, i) => sum + (i.price || 0) * i.qty, 0);
	}

	// What was actually earned minus what market price alone would have
	// given — "how much over market value did I get", not a cost-based
	// profit. 0 for a manual no-card sale.
	function saleOverMarket(s) {
		return s.items.length ? s.price - saleMarketRevenue(s) : 0;
	}

	function salesTotals() {
		let revenue = 0,
			overMarket = 0,
			cardsSold = 0,
			draftCount = 0;
		ovData().sales.forEach((s) => {
			if (!isSoldSale(s)) {
				draftCount++;
				return;
			}
			revenue += s.price || 0;
			cardsSold += s.items.reduce((sum, i) => sum + i.qty, 0);
			if (s.items.length) overMarket += saleOverMarket(s);
		});
		const count = ovData().sales.length - draftCount;
		return { revenue, overMarket, cardsSold, draftCount, count };
	}

	function purchasesTotal() {
		return state.purchases.reduce((sum, p) => sum + (p.amount || 0), 0);
	}

	// ---------- "Fortjeneste over tid" chart ----------

	let CHART_W = 600; // set to the panel's pixel width before drawing
	const CHART_H = 200;
	const CHART_PAD = { left: 56, right: 12, top: 14, bottom: 26 };
	let profitChartPoints = []; // [{x, y, date, cumulative}] in SVG coordinate space, for hover lookup

	// One point per sale date with at least one priced item; a day with
	// several such sales is folded into one step. A manual no-card sale has
	// no market price to compare against, so it's simply excluded.
	let profitMode = "cost"; // "cost" | "market"

	function initProfitModeButtons() {
		document.querySelectorAll(".profit-mode-btn").forEach((btn) => {
			btn.addEventListener("click", () => {
				profitMode = btn.dataset.mode;
				document
					.querySelectorAll(".profit-mode-btn")
					.forEach((b) => b.classList.toggle("active", b === btn));
				renderProfitChart();
			});
		});
	}

	function buildProfitSeries() {
		const byDate = new Map();
		ovData().sales.forEach((s) => {
			if (!isSoldSale(s) || !s.items.length) return;
			let amount = saleOverMarket(s);
			if (profitMode === "cost") {
				const r = saleCostResult(s);
				if (!r.known) return;
				amount = r.profit;
			}
			byDate.set(s.date, (byDate.get(s.date) || 0) + amount);
		});
		const dates = [...byDate.keys()].sort((a, b) => new Date(a) - new Date(b));
		let running = 0;
		return dates.map((date) => {
			running += byDate.get(date);
			return { date, overMarket: running };
		});
	}

	function renderProfitChart() {
		const wrap = document.getElementById("profitChart");
		const series = buildProfitSeries();
		profitChartPoints = [];
		if (series.length < 2) {
			wrap.innerHTML = `<p class="muted">Ikke nok salg til å vise en graf enda.</p>`;
			return;
		}

		const allValues = series.map((p) => p.overMarket);
		const minV = Math.min(0, ...allValues);
		const maxV = Math.max(0, ...allValues);
		const span = maxV - minV || 1;
		const domainMin = minV - span * 0.1;
		const domainMax = maxV + span * 0.1;

		const innerW = CHART_W - CHART_PAD.left - CHART_PAD.right;
		const innerH = CHART_H - CHART_PAD.top - CHART_PAD.bottom;
		const xAt = (i) => CHART_PAD.left + (i / (series.length - 1)) * innerW;
		const yAt = (v) =>
			CHART_PAD.top + innerH - ((v - domainMin) / (domainMax - domainMin)) * innerH;

		const zeroY = yAt(0);
		const color = series[series.length - 1].overMarket >= 0 ? "var(--gain)" : "var(--loss)";
		const linePoints = series.map((p, i) => `${xAt(i)},${yAt(p.overMarket)}`).join(" ");
		const areaPoints = `${xAt(0)},${zeroY} ` + linePoints + ` ${xAt(series.length - 1)},${zeroY}`;

		profitChartPoints = series.map((p, i) => ({
			x: xAt(i),
			y: yAt(p.overMarket),
			date: p.date,
			overMarket: p.overMarket,
		}));
		const last = profitChartPoints[profitChartPoints.length - 1];

		wrap.innerHTML = `
			<svg viewBox="0 0 ${CHART_W} ${CHART_H}" preserveAspectRatio="none" id="profitSvg">
				<line x1="${CHART_PAD.left}" y1="${zeroY}" x2="${CHART_W - CHART_PAD.right}" y2="${zeroY}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3,3" />
				<text x="${CHART_PAD.left - 8}" y="${zeroY + 4}" text-anchor="end" font-size="10" fill="var(--muted)">0 kr</text>
				<polygon points="${areaPoints}" fill="${color}" opacity="0.12" />
				<polyline points="${linePoints}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
				<circle cx="${last.x}" cy="${last.y}" r="4" fill="${color}" />
				<line id="profitCrosshair" x1="${last.x}" y1="${CHART_PAD.top}" x2="${last.x}" y2="${CHART_H - CHART_PAD.bottom}" stroke="var(--muted)" stroke-width="1" class="hidden" />
				<circle id="profitHoverDot" cx="${last.x}" cy="${last.y}" r="4" fill="${color}" class="hidden" />
				<text x="${CHART_PAD.left}" y="${CHART_H - 6}" font-size="10" fill="var(--muted)">${fmtDate(series[0].date)}</text>
				<text x="${CHART_W - CHART_PAD.right}" y="${CHART_H - 6}" text-anchor="end" font-size="10" fill="var(--muted)">${fmtDate(series[series.length - 1].date)}</text>
			</svg>
		`;
	}

	function initProfitChartHover() {
		const container = document.getElementById("profitChartWrap");
		function hide() {
			document.getElementById("profitCrosshair")?.classList.add("hidden");
			document.getElementById("profitHoverDot")?.classList.add("hidden");
			document.getElementById("profitTooltip")?.classList.add("hidden");
		}
		["pointermove", "pointerdown"].forEach((ev) => container.addEventListener(ev, onMove));
		function onMove(e) {
			const svg = document.getElementById("profitSvg");
			if (!svg || profitChartPoints.length < 2) return;
			const rect = svg.getBoundingClientRect();
			const mouseX = ((e.clientX - rect.left) / rect.width) * CHART_W;
			let nearest = profitChartPoints[0];
			let bestDist = Infinity;
			profitChartPoints.forEach((p) => {
				const d = Math.abs(p.x - mouseX);
				if (d < bestDist) {
					bestDist = d;
					nearest = p;
				}
			});
			const crosshair = document.getElementById("profitCrosshair");
			const dot = document.getElementById("profitHoverDot");
			crosshair.setAttribute("x1", nearest.x);
			crosshair.setAttribute("x2", nearest.x);
			crosshair.classList.remove("hidden");
			dot.setAttribute("cx", nearest.x);
			dot.setAttribute("cy", nearest.y);
			dot.classList.remove("hidden");
			const tooltip = document.getElementById("profitTooltip");
			tooltip.textContent = `${fmtDate(nearest.date)} — fortjeneste: ${fmtMoney0(nearest.overMarket)}`;
			tooltip.classList.remove("hidden");
			placeTooltip(tooltip, container, svg, nearest);
		}
		container.addEventListener("pointerleave", (e) => {
			if (e.pointerType === "mouse") hide();
		});
		document.addEventListener("pointerdown", (e) => {
			if (!container.contains(e.target)) hide();
		});
	}

	// ---------- "Måned for måned" ----------

	let period = "12"; // "6" | "12" | "all"
	let activeMonth = null; // "YYYY-MM"

	// Every month from the first in range to the current one, empty ones included.
	function buildMonthSeries() {
		const sold = ovData().sales.filter((s) => isSoldSale(s) && s.date);
		const buys = state.purchases.filter((p) => p.date);
		const key = (y, m) => {
			const d = new Date(y, m, 1);
			return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
		};
		const now = new Date();
		const end = key(now.getFullYear(), now.getMonth());
		const dates = [...sold, ...buys].map((x) => x.date.slice(0, 7)).sort();
		let start = dates[0] || end;
		if (period !== "all") start = key(now.getFullYear(), now.getMonth() - Number(period) + 1);
		if (start > end) start = end; // only future-dated entries
		const months = [];
		let [y, m] = start.split("-").map(Number);
		for (let k = start; k <= end; k = key(y, m++)) {
			if (months.length && months[months.length - 1].month === k) continue;
			months.push({ month: k, sales: 0, buys: 0, profit: 0, count: 0 });
		}
		const byMonth = new Map(months.map((x) => [x.month, x]));
		const inRange = [];
		sold.forEach((s) => {
			const row = byMonth.get(s.date.slice(0, 7));
			if (!row) return;
			inRange.push(s);
			row.sales += s.price || 0;
			row.profit += saleOverMarket(s);
			row.count++;
		});
		buys.forEach((p) => {
			const row = byMonth.get(p.date.slice(0, 7));
			if (row) row.buys += p.amount || 0;
		});
		return { months, sold: inRange };
	}

	function monthLabel(k, long) {
		const [y, m] = k.split("-").map(Number);
		return new Date(y, m - 1, 1).toLocaleDateString(
			"nb-NO",
			long ? { month: "long", year: "numeric" } : { month: "short" },
		);
	}

	function showMonth(row) {
		activeMonth = row.month;
		document.querySelectorAll(".month-col").forEach((el) =>
			el.classList.toggle("active", el.dataset.month === row.month),
		);
		document.getElementById("monthDetail").textContent =
			`${monthLabel(row.month, true)}: salg ${fmtMoney0(row.sales)} (${row.count} stk), ` +
			`kjøp ${fmtMoney0(row.buys)}, netto ${fmtMoney0(row.sales - row.buys)}`;
	}

	function renderMonthly() {
		const { months, sold } = buildMonthSeries();
		const sum = (f) => months.reduce((t, r) => t + r[f], 0);
		const revenue = sum("sales");
		const spent = sum("buys");
		const stat = (label, value, cls = "") =>
			`<div><div class="stat-label">${label}</div><div class="stat-value-sm ${cls}">${value}</div></div>`;
		document.getElementById("periodStats").innerHTML =
			stat("Salg", fmtMoney0(revenue)) +
			stat("Kjøp", fmtMoney0(spent)) +
			stat("Netto", fmtMoney0(revenue - spent), gainClass(revenue - spent));

		const max = Math.max(1, ...months.map((r) => Math.max(r.sales, r.buys)));
		const bar = (v, cls) =>
			`<div class="month-bar ${cls}" style="height:${v > 0 ? Math.max(2, (v / max) * 100) : 0}%"></div>`;
		const chart = document.getElementById("monthChart");
		chart.innerHTML = months
			.map(
				(r) => `<button type="button" class="month-col" data-month="${r.month}" aria-label="${monthLabel(r.month, true)}: salg ${fmtMoney0(r.sales)}, kjøp ${fmtMoney0(r.buys)}">
					<div class="month-bars">${bar(r.sales, "sales")}${bar(r.buys, "buys")}</div>
					<span>${monthLabel(r.month)}</span></button>`,
			)
			.join("");
		chart.querySelectorAll(".month-col").forEach((el, i) => {
			["mouseenter", "focus", "click"].forEach((ev) =>
				el.addEventListener(ev, () => showMonth(months[i])),
			);
		});
		showMonth(months.find((r) => r.month === activeMonth) || months[months.length - 1]);
		chart.parentElement.scrollLeft = chart.scrollWidth;

		document.getElementById("monthTable").innerHTML =
			"<tr><th>Måned</th><th>Salg</th><th>Kjøp</th><th>Netto</th></tr>" +
			[...months]
				.reverse()
				.map(
					(r) => `<tr><td>${monthLabel(r.month, true)}</td><td>${fmtMoney0(r.sales)}</td><td>${fmtMoney0(r.buys)}</td><td class="${gainClass(r.sales - r.buys)}">${fmtMoney0(r.sales - r.buys)}</td></tr>`,
				)
				.join("");

		const platforms = new Map();
		sold.forEach((s) => {
			const k = s.platform || "Ukjent";
			platforms.set(k, (platforms.get(k) || 0) + (s.price || 0));
		});
		const rows = [...platforms].sort((a, b) => b[1] - a[1]);
		// One platform alone says nothing.
		document.getElementById("platformSection").classList.toggle("hidden", rows.length < 2);
		const top = Math.max(1, ...rows.map((r) => r[1]));
		document.getElementById("platformBars").innerHTML = rows.length
			? rows
					.map(
						([name, v]) => `<div class="pf-bar-row"><span class="pf-bar-label">${escapeHTML(name)}</span>
						<div class="pf-bar-track"><div class="pf-bar-fill" style="width:${(v / top) * 100}%"></div></div>
						<span class="pf-bar-value">${fmtMoney0(v)}</span></div>`,
					)
					.join("")
			: `<p class="muted">Ingen salg i perioden.</p>`;
	}

	function initPeriodButtons() {
		document.querySelectorAll(".period-btn[data-period]").forEach((btn) => {
			btn.addEventListener("click", () => {
				period = btn.dataset.period;
				document.querySelectorAll(".period-btn[data-period]").forEach((b) => b.classList.toggle("active", b === btn));
				renderMonthly();
			});
		});
		let timer = null;
		window.addEventListener("resize", () => {
			clearTimeout(timer);
			timer = setTimeout(renderOversikt, 200);
		});
	}

	// ---------- tabs ----------

	function initTabs() {
		document.querySelectorAll(".tab-btn").forEach((btn) => {
			btn.addEventListener("click", () => switchTab(btn.dataset.tab));
		});
	}
	function switchTab(tab) {
		document
			.querySelectorAll(".tab-btn")
			.forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
		document
			.querySelectorAll(".view")
			.forEach((v) => v.classList.toggle("active", v.id === `view-${tab}`));
		if (tab === "oversikt") renderOversikt(); // charts need a visible width
	}

	// ---------- render: Oversikt ----------

	function renderOversikt() {
		const hasData =
			state.cards.length > 0 || state.sales.length > 0 || state.purchases.length > 0;
		document.getElementById("emptyState").classList.toggle("hidden", hasData);
		document
			.getElementById("oversiktContent")
			.classList.toggle("hidden", !hasData);
		if (!hasData) return;

		const st = salesTotals();
		const ct = collectionTotals();

		document.getElementById("statRevenue").textContent = fmtMoney0(st.revenue);
		document.getElementById("statSalesNote").textContent =
			`${st.count} salg · ${st.cardsSold} kort` +
			(st.draftCount ? ` · ${st.draftCount} kladd${st.draftCount === 1 ? "" : "er"} ikke med` : "");
		document.getElementById("statValue").textContent = fmtMoney0(ct.value);
		document.getElementById("statCardsLeft").textContent = String(ct.qty);
		document.getElementById("statPriceDate").textContent = state.meta.priceDate
			? fmtDate(state.meta.priceDate)
			: "–";

		const spent = purchasesTotal();
		document.getElementById("statSpent").textContent = fmtMoney0(spent);
		document.getElementById("statSpentNote").textContent = state.purchases.length
			? `${state.purchases.length} kjøp`
			: "Ingen kjøp registrert";
		const total = st.revenue + ct.value - spent;
		const totalEl = document.getElementById("statNetWithValue");
		totalEl.textContent = fmtMoney0(total);
		totalEl.className = `stat-value hero-value ${gainClass(total)}`;

		const wrapW = document.getElementById("profitChartWrap").clientWidth;
		if (wrapW > 0) CHART_W = Math.max(280, wrapW - 34);
		renderCostOverview();
		renderMarketPct();
		renderBreakeven();
		renderMovers();
		renderPackResult();
		renderGoals();
		renderInnsikt();
		document.getElementById("hideOldLabel").classList.toggle(
			"hidden",
			!state.cards.some((c) => c.pf === OLD_PF) &&
				!state.sales.some((s) => s.items.some((i) => i.pf === OLD_PF)),
		);
		renderResultTable();
		renderMonthly();
		renderProfitChart();

		const top = [...ovData().cards]
			.sort((a, b) => cardValue(b) - cardValue(a))
			.slice(0, 8);
		document.getElementById("topCards").innerHTML = top.length
			? top
					.map((c) => {
						const g = cardGain(c);
						return `
			<div class="mini-sale">
				<span class="mini-sale-title">${escapeHTML(c.name)} <span class="muted">${escapeHTML(c.set)} · #${escapeHTML(c.no)}${c.qty > 1 ? ` ×${c.qty}` : ""}</span></span>
				<span class="mini-sale-date">${hasCost(c) ? `${fmtMoney0(c.cost * c.qty)} → ` : ""}${fmtMoney0(cardValue(c))}</span>
				<span class="mini-sale-price ${g == null ? "muted" : gainClass(g)}">${g == null ? "ukjent kost" : (g > 0 ? "+" : "") + fmtMoney0(g)}</span>
			</div>`;
					})
					.join("")
			: `<p class="muted">Ingen kort.</p>`;
	}

	// ---------- render: Samling ----------

	function populateFilterOptions() {
		const pfSel = document.getElementById("filterPortfolio");
		const varSel = document.getElementById("filterVariant");
		const pfs = [...new Set(state.cards.map((c) => c.pf))].sort();
		const vars = [...new Set(state.cards.map((c) => c.variant))].sort();
		const keepPf = pfSel.value;
		const keepVar = varSel.value;
		pfSel.innerHTML =
			`<option value="">Alle porteføljer</option>` +
			pfs.map((pf) => `<option value="${escapeHTML(pf)}">${escapeHTML(pf)}</option>`).join("");
		varSel.innerHTML =
			`<option value="">Alle varianter</option>` +
			vars.map((v) => `<option value="${escapeHTML(v)}">${escapeHTML(v)}</option>`).join("");
		if (pfs.includes(keepPf)) pfSel.value = keepPf;
		if (vars.includes(keepVar)) varSel.value = keepVar;
	}

	function filteredSortedCards() {
		const q = document.getElementById("searchInput").value.trim().toLowerCase();
		const pf = document.getElementById("filterPortfolio").value;
		const variant = document.getElementById("filterVariant").value;
		const sort = document.getElementById("sortSelect").value;

		let list = state.cards.filter((c) => {
			if (pf && c.pf !== pf) return false;
			if (variant && c.variant !== variant) return false;
			if (document.getElementById("filterNoCost").checked && hasCost(c)) return false;
			if (
				q &&
				!(
					c.name.toLowerCase().includes(q) ||
					c.set.toLowerCase().includes(q) ||
					c.no.toLowerCase().includes(q) ||
					(c.rarity || "").toLowerCase().includes(q)
				)
			)
				return false;
			return true;
		});

		const sorters = {
			nyeste: (a, b) => new Date(b.added) - new Date(a.added),
			eldste: (a, b) => new Date(a.added) - new Date(b.added),
			verdi: (a, b) => cardValue(b) - cardValue(a),
			navn: (a, b) => a.name.localeCompare(b.name, "nb"),
			gevinst: (a, b) => (cardGain(b) ?? -Infinity) - (cardGain(a) ?? -Infinity),
			tap: (a, b) => (cardGain(a) ?? Infinity) - (cardGain(b) ?? Infinity),
		};
		list.sort(sorters[sort] || sorters.nyeste);
		return list;
	}

	function variantChipHTML(variant) {
		const isHolo = /holo/i.test(variant || "");
		return `<span class="chip ${isHolo ? "chip-holo" : ""}">${escapeHTML(variant || "–")}</span>`;
	}

	function renderSamling() {
		populateFilterOptions();
		const list = filteredSortedCards();
		const visible = list.slice(0, collectionPageSize);

		document.getElementById("collectionSummary").textContent = list.length
			? `${list.length} kort · verdi ${fmtMoney0(list.reduce((s, c) => s + cardValue(c), 0))}`
			: "Ingen kort matcher filtrene.";

		const body = document.getElementById("collectionBody");
		body.innerHTML = visible
			.map((c) => {
				return `
			<tr data-id="${escapeHTML(c.id)}">
				<td class="c-chk"><input type="checkbox" class="row-chk" data-id="${escapeHTML(c.id)}" ${selectedIds.has(c.id) ? "checked" : ""}></td>
				<td class="c-card">
					<div class="cell-name card-img-link" data-id="${escapeHTML(c.id)}" title="Vis kortbilde">${escapeHTML(c.name)}</div>
					<div class="cell-sub">${escapeHTML(c.set)} · #${escapeHTML(c.no)}</div>
					<div class="cell-sub">${escapeHTML(c.pf)} · lagt til ${fmtDate(c.added)}</div>
				</td>
				<td class="c-var">${variantChipHTML(c.variant)}</td>
				<td class="mono num r" data-label="Antall">${c.qty}</td>
				<td class="mono num r" data-label="Verdi">${fmtMoney2(cardValue(c))}</td>
				<td class="mono num r" data-label="Kost/stk">${hasCost(c) ? fmtMoney2(c.cost) : "–"}</td>
				<td class="mono num r ${gainClass(cardGain(c) || 0)}" data-label="Gevinst">${hasCost(c) ? fmtMoney2(cardGain(c)) : "–"}</td>
				<td class="c-act"><div class="row-actions">
					<button type="button" class="btn-sm edit-row-btn" data-id="${escapeHTML(c.id)}">Rediger</button>
					<button type="button" class="btn-sm sell-row-btn" data-id="${escapeHTML(c.id)}">Selg</button>
					<button type="button" class="btn-sm delete-row-btn" data-id="${escapeHTML(c.id)}">Slett</button>
				</div></td>
			</tr>`;
			})
			.join("");

		document.getElementById("showMoreBtn").classList.toggle(
			"hidden",
			list.length <= visible.length,
		);

		const headChk = document.getElementById("selectAllChk");
		const visibleIds = visible.map((c) => c.id);
		headChk.checked =
			visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));

		updateSelectionBar();
	}

	function updateSelectionBar() {
		const bar = document.getElementById("selectionBar");
		if (selectedIds.size === 0) {
			bar.classList.add("hidden");
			return;
		}
		bar.classList.remove("hidden");
		const cards = state.cards.filter((c) => selectedIds.has(c.id));
		const value = cards.reduce((s, c) => s + cardValue(c), 0);
		document.getElementById("selectionSummary").textContent =
			`${cards.length} valgt · ${fmtMoney0(value)}`;
	}

	function initSamlingEvents() {
		["searchInput", "filterPortfolio", "filterVariant", "sortSelect", "filterNoCost"].forEach(
			(id) => {
				const el = document.getElementById(id);
				el.addEventListener("input", () => {
					collectionPageSize = 100;
					renderSamling();
				});
				el.addEventListener("change", () => {
					collectionPageSize = 100;
					renderSamling();
				});
			},
		);

		document.getElementById("showMoreBtn").addEventListener("click", () => {
			collectionPageSize += 100;
			renderSamling();
		});

		document.getElementById("selectAllChk").addEventListener("change", (e) => {
			const visible = filteredSortedCards().slice(0, collectionPageSize);
			visible.forEach((c) => {
				if (e.target.checked) selectedIds.add(c.id);
				else selectedIds.delete(c.id);
			});
			renderSamling();
		});

		document.getElementById("collectionBody").addEventListener("click", async (e) => {
			const sellBtn = e.target.closest(".sell-row-btn");
			if (sellBtn) {
				openNewSaleDialogWithCards([sellBtn.dataset.id]);
				return;
			}
			const editBtn = e.target.closest(".edit-row-btn");
			if (editBtn) {
				openCardDialog(editBtn.dataset.id);
				return;
			}
			const deleteBtn = e.target.closest(".delete-row-btn");
			if (deleteBtn) {
				const id = deleteBtn.dataset.id;
				const card = state.cards.find((c) => c.id === id);
				const ok = await confirmDialog(
					`Slette ${card ? card.name : "kortet"} fra samlingen? Dette kan ikke angres.`,
				);
				if (!ok) return;
				selectedIds.delete(id);
				mutate((s) => {
					const idx = s.cards.findIndex((c) => c.id === id);
					if (idx !== -1) s.cards.splice(idx, 1);
				});
				return;
			}
			const chk = e.target.closest(".row-chk");
			if (chk) {
				if (chk.checked) selectedIds.add(chk.dataset.id);
				else selectedIds.delete(chk.dataset.id);
				updateSelectionBar();
				const headChk = document.getElementById("selectAllChk");
				const visibleIds = filteredSortedCards()
					.slice(0, collectionPageSize)
					.map((c) => c.id);
				headChk.checked =
					visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
			}
		});

		document.getElementById("sellSelectedBtn").addEventListener("click", () => {
			openNewSaleDialogWithCards([...selectedIds]);
			selectedIds.clear();
		});

		document.getElementById("bulkDeleteBtn").addEventListener("click", async () => {
			const ids = [...selectedIds];
			const ok = await confirmDialog(
				`Slette ${ids.length} valgte kort fra samlingen? Dette kan ikke angres.`,
			);
			if (!ok) return;
			mutate((s) => {
				s.cards = s.cards.filter((c) => !ids.includes(c.id));
			});
			selectedIds.clear();
		});

		document.getElementById("bulkCostBtn").addEventListener("click", () => {
			const copies = state.cards
				.filter((c) => selectedIds.has(c.id))
				.reduce((n, c) => n + c.qty, 0);
			document.getElementById("bulkCostCount").textContent =
				`${selectedIds.size} valgte rader, ${copies} kort.`;
			document.getElementById("bulkCostValue").value = "";
			document.getElementById("bulkCostError").textContent = "";
			document.getElementById("bulkCostDialog").showModal();
		});
		document.getElementById("bulkCostCancelBtn").addEventListener("click", () => {
			document.getElementById("bulkCostDialog").close();
		});
		document.getElementById("bulkCostForm").addEventListener("submit", (e) => {
			e.preventDefault();
			const amount = parseFloat(document.getElementById("bulkCostValue").value.trim().replace(",", "."));
			if (!(amount >= 0)) {
				document.getElementById("bulkCostError").textContent = "Oppgi et beløp.";
				return;
			}
			const isTotal = document.getElementById("bulkCostMode").value === "total";
			mutate((s) => {
				const chosen = s.cards.filter((c) => selectedIds.has(c.id));
				const copies = chosen.reduce((n, c) => n + c.qty, 0);
				if (!copies) return;
				const each = round2(isTotal ? amount / copies : amount);
				chosen.forEach((c) => (c.cost = each));
			});
			document.getElementById("bulkCostDialog").close();
		});

		document.getElementById("bulkMoveBtn").addEventListener("click", () => {
			document.getElementById("bulkMoveCount").textContent =
				`Flytter ${selectedIds.size} valgte kort.`;
			document.getElementById("bulkMoveValue").value = "";
			document.getElementById("bulkMoveError").textContent = "";
			document.getElementById("bulkMovePfOptions").innerHTML = [
				...new Set(state.cards.map((c) => c.pf)),
			]
				.sort()
				.map((pf) => `<option value="${escapeHTML(pf)}"></option>`)
				.join("");
			document.getElementById("bulkMoveDialog").showModal();
		});
		document.getElementById("bulkMoveCancelBtn").addEventListener("click", () => {
			document.getElementById("bulkMoveDialog").close();
		});
		document.getElementById("bulkMoveForm").addEventListener("submit", (e) => {
			e.preventDefault();
			const newPf = document.getElementById("bulkMoveValue").value.trim();
			if (!newPf) {
				document.getElementById("bulkMoveError").textContent =
					"Oppgi en portefølje.";
				return;
			}
			const ids = [...selectedIds];
			mutate((s) => {
				ids.forEach((id) => {
					const card = s.cards.find((c) => c.id === id);
					if (card) movePortfolio(s, card, newPf);
				});
			});
			document.getElementById("bulkMoveDialog").close();
		});
	}

	function saleTitle(items) {
		if (items.length === 1) return items[0].name;
		const totalQty = items.reduce((s, i) => s + i.qty, 0);
		const names = items.map((i) => i.name);
		const shown = names.slice(0, 3).join(", ");
		return `${totalQty} kort: ${shown}${names.length > 3 ? " …" : ""}`;
	}

	// ---------- Legg til / rediger kort ----------

	function openCardDialog(cardId) {
		editingCardId = cardId || null;
		const card = editingCardId
			? state.cards.find((c) => c.id === editingCardId)
			: null;

		document.getElementById("cardDialogTitle").textContent = card
			? "Rediger kort"
			: "Legg til kort";
		document.getElementById("cardName").value = card ? card.name : "";
		document.getElementById("cardSet").value = card ? card.set : "";
		document.getElementById("cardNo").value = card ? card.no : "";
		document.getElementById("cardRarity").value = card ? card.rarity || "" : "";
		document.getElementById("cardVariant").value = card ? card.variant : "";
		document.getElementById("cardCond").value = card ? card.cond : "";
		document.getElementById("cardPf").value = card ? card.pf : "Main";
		document.getElementById("cardQty").value = card ? card.qty : 1;
		document.getElementById("cardPrice").value = card ? card.price : "";
		document.getElementById("cardCost").value = card && hasCost(card) ? card.cost : "";
		document.getElementById("cardAdded").value = card ? card.added : todayLocalISO();
		document.getElementById("cardError").textContent = "";
		document.getElementById("cardDialog").showModal();
	}

	// Sums qty when merging a card into an id that already exists. Cost is the
	// weighted average; if only one side has a cost, that one is kept.
	function mergeCardInto(target, extra) {
		if (hasCost(extra)) {
			target.cost = hasCost(target)
				? round2((target.cost * target.qty + extra.cost * extra.qty) / (target.qty + extra.qty))
				: extra.cost;
		}
		target.qty += extra.qty;
		target.price = extra.price;
	}

	// Changes a card's portfolio and keeps `id` (which embeds `pf`) in sync.
	// If another card already occupies the resulting id (same
	// set/name/no/variant/cond under the new pf), merges into it instead of
	// creating a duplicate-id row. Used by both the bulk "Flytt portefølje"
	// action and CSV import syncing a card's pf to what Collectr reports.
	function movePortfolio(s, card, newPf) {
		if (card.pf === newPf) return;
		const newId = window.KB.csv.buildId(
			newPf,
			card.set,
			card.name,
			card.no,
			card.variant,
			card.cond,
		);
		const other = s.cards.find((c) => c !== card && c.id === newId);
		if (other) {
			mergeCardInto(other, card);
			s.cards = s.cards.filter((c) => c !== card);
		} else {
			card.pf = newPf;
			card.id = newId;
		}
	}

	function initCardDialog() {
		document.getElementById("cardCancelBtn").addEventListener("click", () => {
			document.getElementById("cardDialog").close();
		});

		document.getElementById("cardDialogForm").addEventListener("submit", (e) => {
			e.preventDefault();
			const name = document.getElementById("cardName").value.trim();
			const set_ = document.getElementById("cardSet").value.trim();
			const no = document.getElementById("cardNo").value.trim();
			const rarity = document.getElementById("cardRarity").value.trim();
			const variant = document.getElementById("cardVariant").value.trim();
			const cond = document.getElementById("cardCond").value.trim();
			const pf = document.getElementById("cardPf").value.trim();
			const qty = parseInt(document.getElementById("cardQty").value, 10);
			const priceRaw = document.getElementById("cardPrice").value.trim();
			const price = parseFloat(priceRaw.replace(",", "."));
			const added = document.getElementById("cardAdded").value || todayLocalISO();

			const costRaw = document.getElementById("cardCost").value.trim();
			const cost = costRaw === "" ? null : parseFloat(costRaw.replace(",", "."));

			if (!name || isNaN(qty) || qty < 1 || isNaN(price) || price < 0 || (cost != null && !(cost >= 0))) {
				document.getElementById("cardError").textContent =
					"Oppgi navn, et gyldig antall og en gyldig verdi.";
				return;
			}

			const id = window.KB.csv.buildId(pf, set_, name, no, variant, cond);
			const newData = { id, pf, set: set_, name, no, rarity, variant, cond, qty, price, added };
			if (cost != null) newData.cost = cost;

			mutate((s) => {
				if (editingCardId) {
					const idx = s.cards.findIndex((c) => c.id === editingCardId);
					if (idx === -1) return;
					if (id !== editingCardId) {
						const other = s.cards.find((c) => c.id === id);
						if (other) {
							mergeCardInto(other, newData);
							s.cards.splice(idx, 1);
						} else {
							s.cards[idx] = newData;
						}
					} else {
						s.cards[idx] = newData;
					}
				} else {
					const existing = s.cards.find((c) => c.id === id);
					if (existing) mergeCardInto(existing, newData);
					else s.cards.push(newData);
				}
			});

			editingCardId = null;
			document.getElementById("cardDialog").close();
		});
	}

	// ---------- Legg til kort via TCGdex-søk ----------

	function openFindCardDialog() {
		findResults = [];
		findShowCount = 30;
		findLoadedDetailIds = new Set();
		findSelectedDetail = null;
		findLastQuery = null;
		document.getElementById("findNameInput").value = "";
		document.getElementById("findNoInput").value = "";
		document.getElementById("findStatus").textContent = "";
		document.getElementById("findStatus").className = "import-status";
		document.getElementById("findRetryBtn").classList.add("hidden");
		document.getElementById("findResultsList").innerHTML = "";
		document.getElementById("findShowMoreBtn").classList.add("hidden");
		document.getElementById("findSearchStep").classList.remove("hidden");
		document.getElementById("findDetailStep").classList.add("hidden");
		document.getElementById("findCardDialog").showModal();
		document.getElementById("findNameInput").focus();
	}

	function scheduleFindSearch() {
		clearTimeout(findDebounceTimer);
		findDebounceTimer = setTimeout(runFindSearch, 300);
	}

	function runFindSearch() {
		const name = document.getElementById("findNameInput").value.trim();
		const noQuery = document.getElementById("findNoInput").value.trim();
		const statusEl = document.getElementById("findStatus");
		const listEl = document.getElementById("findResultsList");

		if (findSearchController) findSearchController.abort();
		findShowCount = 30;
		findLoadedDetailIds = new Set();
		findResults = [];
		document.getElementById("findShowMoreBtn").classList.add("hidden");
		document.getElementById("findRetryBtn").classList.add("hidden");

		if (!name) {
			statusEl.textContent = "";
			statusEl.className = "import-status";
			listEl.innerHTML = "";
			return;
		}

		findLastQuery = { name, no: noQuery };
		statusEl.textContent = "Søker…";
		statusEl.className = "import-status";
		listEl.innerHTML = "";

		findSearchController = new AbortController();
		window.KB.tcgdex
			.searchCards(name, { signal: findSearchController.signal })
			.then((rows) => {
				let filtered = rows;
				if (noQuery) {
					const num = parseInt(noQuery, 10);
					if (!isNaN(num)) {
						filtered = rows.filter((r) => parseInt(r.localId, 10) === num);
					}
				}
				findResults = filtered;
				if (!filtered.length) {
					statusEl.textContent = `Fant ingen treff for «${name}».`;
					statusEl.className = "import-status";
				} else {
					statusEl.textContent = "";
				}
				renderFindResults();
			})
			.catch((err) => {
				if (err.name === "AbortError") return;
				if (err.status === 429) {
					statusEl.textContent =
						"For mange forespørsler mot TCGdex akkurat nå. Prøv igjen om litt.";
				} else {
					statusEl.textContent =
						"Kunne ikke nå TCGdex. Sjekk nettforbindelsen og prøv igjen, eller legg til kortet manuelt.";
				}
				statusEl.className = "import-status err";
				document.getElementById("findRetryBtn").classList.remove("hidden");
				listEl.innerHTML = "";
			});
	}

	function renderFindResults() {
		const listEl = document.getElementById("findResultsList");
		const visible = findResults.slice(0, findShowCount);
		listEl.innerHTML = visible
			.map((r) => {
				const img = r.image
					? `<img src="${escapeHTML(r.image + "/low.webp")}" alt="${escapeHTML(r.name)}" loading="lazy">`
					: `<span class="find-result-noimg" aria-hidden="true"></span>`;
				return `
				<button type="button" class="find-result" data-id="${escapeHTML(r.id)}">
					${img}
					<span class="find-result-info">
						<span class="find-result-name">${escapeHTML(r.name)}</span>
						<span class="find-result-sub mono" data-detail-for="${escapeHTML(r.id)}">#${escapeHTML(r.localId)} · henter sett …</span>
					</span>
				</button>`;
			})
			.join("");
		document
			.getElementById("findShowMoreBtn")
			.classList.toggle("hidden", findResults.length <= visible.length);
		loadDetailsForVisible(visible);
	}

	function loadDetailsForVisible(visible) {
		const toLoad = visible.filter((r) => !findLoadedDetailIds.has(r.id));
		toLoad.forEach((r) => findLoadedDetailIds.add(r.id));
		if (!toLoad.length) return;
		window.KB.tcgdex
			.mapWithConcurrency(toLoad, 4, (r) =>
				window.KB.tcgdex
					.getCardDetail(r.id)
					.then((detail) => ({ id: r.id, detail }))
					.catch((error) => ({ id: r.id, error })),
			)
			.then((results) => {
				results.forEach((res) => {
					if (!res) return;
					const sub = document.querySelector(`[data-detail-for="${res.id}"]`);
					if (!sub) return;
					if (res.detail) {
						const d = res.detail;
						const official = d.set && d.set.cardCount && d.set.cardCount.official;
						const no = official ? `${d.localId}/${official}` : d.localId;
						const setName = d.set ? d.set.name : "Ukjent sett";
						sub.textContent = `${setName} · #${no}${d.rarity ? " · " + d.rarity : ""}`;
					} else {
						sub.textContent = `#${visible.find((v) => v.id === res.id)?.localId ?? ""} · sett utilgjengelig`;
					}
				});
			});
	}

	function priceLineText(v, usdRate, eurRate) {
		if (v.usd != null && usdRate) return `${v.label}: $${v.usd.toFixed(2)} → ${fmtMoney2(v.usd * usdRate)}`;
		if (v.usd != null) return `${v.label}: $${v.usd.toFixed(2)} (valutakurs ikke tilgjengig)`;
		if (v.eur != null && eurRate) return `${v.label}: €${v.eur.toFixed(2)} → ${fmtMoney2(v.eur * eurRate)}`;
		if (v.eur != null) return `${v.label}: €${v.eur.toFixed(2)} (valutakurs ikke tilgjengig)`;
		return `${v.label}: pris ikke tilgjengig fra TCGdex`;
	}

	function priceForVariantLabel(label) {
		const variants = (findSelectedDetail && findSelectedDetail._variants) || [];
		const v = variants.find((x) => x.label === label);
		if (!v) return null;
		const { _usdRate: usdRate, _eurRate: eurRate } = findSelectedDetail;
		if (v.usd != null && usdRate) return v.usd * usdRate;
		if (v.eur != null && eurRate) return v.eur * eurRate;
		return null;
	}

	function currentFindSoftKey() {
		const variant = document.getElementById("findVariant").value;
		return `${findSelectedDetail.name}|${findSelectedDetail._no}|${variant}`.toLowerCase();
	}

	function refreshFindDupUI() {
		const key = currentFindSoftKey();
		const dups = state.cards.filter((c) => cardSoftKey(c) === key);
		const notice = document.getElementById("findDupNotice");
		const addBtn = document.getElementById("findAddBtn");
		const incBtn = document.getElementById("findIncreaseBtn");
		const newBtn = document.getElementById("findAddAsNewBtn");
		if (dups.length) {
			const totalQty = dups.reduce((s, c) => s + c.qty, 0);
			notice.textContent = `Du har allerede ${totalQty} av dette.`;
			notice.classList.remove("hidden");
			addBtn.classList.add("hidden");
			incBtn.classList.remove("hidden");
			newBtn.classList.remove("hidden");
		} else {
			notice.classList.add("hidden");
			addBtn.classList.remove("hidden");
			incBtn.classList.add("hidden");
			newBtn.classList.add("hidden");
		}
	}

	function populateFindPfSelect() {
		const pfs = [...new Set(state.cards.map((c) => c.pf))].filter(
			(p) => p && p !== "Manuelt",
		).sort();
		const options = ["Manuelt", ...pfs];
		const selectEl = document.getElementById("findPf");
		selectEl.innerHTML =
			options.map((p) => `<option value="${escapeHTML(p)}">${escapeHTML(p)}</option>`).join("") +
			`<option value="__new__">Ny …</option>`;
		selectEl.value = "Manuelt";
		document.getElementById("findPfNew").classList.add("hidden");
		document.getElementById("findPfNew").value = "";
	}

	function selectFindCard(tcgId) {
		const statusEl = document.getElementById("findStatus");
		statusEl.textContent = "Henter kortdetaljer…";
		statusEl.className = "import-status";
		Promise.all([
			window.KB.tcgdex.getCardDetail(tcgId),
			window.KB.tcgdex.getUsdNokRate(),
			window.KB.tcgdex.getEurNokRate(),
		])
			.then(([detail, usdRate, eurRate]) => {
				const official = detail.set && detail.set.cardCount && detail.set.cardCount.official;
				const no = official ? `${detail.localId}/${official}` : detail.localId;
				const variants = window.KB.tcgdex.priceByVariant(detail);
				findSelectedDetail = {
					...detail,
					_no: no,
					_variants: variants,
					_usdRate: usdRate,
					_eurRate: eurRate,
				};

				const imgEl = document.getElementById("findDetailImage");
				if (detail.image) {
					imgEl.src = detail.image + "/low.webp";
					imgEl.alt = detail.name;
					imgEl.style.display = "";
				} else {
					imgEl.style.display = "none";
				}
				document.getElementById("findDetailName").textContent = detail.name;
				document.getElementById("findDetailMeta").textContent =
					`${detail.set ? detail.set.name : "Ukjent sett"} · #${no}${detail.rarity ? " · " + detail.rarity : ""}`;

				const selectEl = document.getElementById("findVariant");
				const infoEl = document.getElementById("findPriceInfo");
				if (!variants.length) {
					selectEl.innerHTML = `<option value="Normal">Normal</option>`;
					infoEl.textContent = "Ingen variant- eller prisinformasjon fra TCGdex for dette kortet.";
				} else {
					selectEl.innerHTML = variants
						.map((v) => `<option value="${escapeHTML(v.label)}">${escapeHTML(v.label)}</option>`)
						.join("");
					infoEl.innerHTML = variants
						.map((v) => `<div>${escapeHTML(priceLineText(v, usdRate, eurRate))}</div>`)
						.join("");
				}

				document.getElementById("findCond").value = "Near Mint";
				document.getElementById("findQty").value = 1;
				document.getElementById("findAdded").value = todayLocalISO();
				document.getElementById("findDetailError").textContent = "";
				const initialPrice = priceForVariantLabel(selectEl.value);
				document.getElementById("findPrice").value = initialPrice != null ? initialPrice.toFixed(2) : "";
				populateFindPfSelect();
				refreshFindDupUI();

				statusEl.textContent = "";
				document.getElementById("findSearchStep").classList.add("hidden");
				document.getElementById("findDetailStep").classList.remove("hidden");
			})
			.catch(() => {
				statusEl.textContent =
					"Kunne ikke hente kortdetaljer. Prøv igjen, eller legg til kortet manuelt.";
				statusEl.className = "import-status err";
				document.getElementById("findRetryBtn").classList.add("hidden");
			});
	}

	function readFindForm() {
		const pfSelect = document.getElementById("findPf").value;
		const pf =
			pfSelect === "__new__"
				? document.getElementById("findPfNew").value.trim() || "Manuelt"
				: pfSelect;
		return {
			variant: document.getElementById("findVariant").value,
			cond: document.getElementById("findCond").value.trim() || "Near Mint",
			qty: parseInt(document.getElementById("findQty").value, 10),
			price: parseFloat(document.getElementById("findPrice").value.replace(",", ".")),
			pf,
			added: document.getElementById("findAdded").value || todayLocalISO(),
		};
	}

	function validateFindForm(f) {
		if (isNaN(f.qty) || f.qty < 1) return "Oppgi et gyldig antall.";
		if (isNaN(f.price) || f.price < 0) return "Oppgi en gyldig pris i NOK.";
		if (
			document.getElementById("findPf").value === "__new__" &&
			!document.getElementById("findPfNew").value.trim()
		)
			return "Oppgi navn på den nye porteføljen.";
		return null;
	}

	function buildFindCard(f) {
		const name = findSelectedDetail.name;
		const no = findSelectedDetail._no;
		const set_ = findSelectedDetail.set ? findSelectedDetail.set.name : "";
		const rarity = findSelectedDetail.rarity || "";
		const id = window.KB.csv.buildId(f.pf, set_, name, no, f.variant, f.cond);
		return {
			id,
			pf: f.pf,
			set: set_,
			name,
			no,
			rarity,
			variant: f.variant,
			cond: f.cond,
			qty: f.qty,
			price: f.price,
			added: f.added,
		};
	}

	function addFindCardToCollection() {
		const card = buildFindCard(readFindForm());
		mutate((s) => {
			const existing = s.cards.find((c) => c.id === card.id);
			if (existing) mergeCardInto(existing, card);
			else s.cards.push(card);
		});
	}

	function initFindCardDialog() {
		document.getElementById("findCardBtn").addEventListener("click", openFindCardDialog);
		document.getElementById("findCancelBtn").addEventListener("click", () => {
			document.getElementById("findCardDialog").close();
		});
		document.getElementById("findDetailCancelBtn").addEventListener("click", () => {
			document.getElementById("findCardDialog").close();
		});
		document.getElementById("findRetryBtn").addEventListener("click", runFindSearch);
		document.getElementById("findBackBtn").addEventListener("click", () => {
			document.getElementById("findDetailStep").classList.add("hidden");
			document.getElementById("findSearchStep").classList.remove("hidden");
		});
		document.getElementById("findManualLink").addEventListener("click", () => {
			const typedName = document.getElementById("findNameInput").value.trim();
			document.getElementById("findCardDialog").close();
			openCardDialog(null);
			if (typedName) document.getElementById("cardName").value = typedName;
		});

		["findNameInput", "findNoInput"].forEach((id) => {
			document.getElementById(id).addEventListener("input", scheduleFindSearch);
		});

		document.getElementById("findResultsList").addEventListener("click", (e) => {
			const btn = e.target.closest(".find-result");
			if (btn) selectFindCard(btn.dataset.id);
		});

		document.getElementById("findShowMoreBtn").addEventListener("click", () => {
			findShowCount += 30;
			renderFindResults();
		});

		document.getElementById("findVariant").addEventListener("change", () => {
			const price = priceForVariantLabel(document.getElementById("findVariant").value);
			document.getElementById("findPrice").value = price != null ? price.toFixed(2) : "";
			refreshFindDupUI();
		});

		document.getElementById("findPf").addEventListener("change", (e) => {
			document.getElementById("findPfNew").classList.toggle("hidden", e.target.value !== "__new__");
		});

		document.getElementById("findDetailForm").addEventListener("submit", (e) => {
			e.preventDefault();
			const f = readFindForm();
			const err = validateFindForm(f);
			if (err) {
				document.getElementById("findDetailError").textContent = err;
				return;
			}
			addFindCardToCollection();
			document.getElementById("findCardDialog").close();
		});

		document.getElementById("findIncreaseBtn").addEventListener("click", () => {
			const f = readFindForm();
			const err = validateFindForm(f);
			if (err) {
				document.getElementById("findDetailError").textContent = err;
				return;
			}
			const key = currentFindSoftKey();
			mutate((s) => {
				const target = s.cards.find((c) => cardSoftKey(c) === key);
				if (target) target.qty += f.qty;
			});
			document.getElementById("findCardDialog").close();
		});

		document.getElementById("findAddAsNewBtn").addEventListener("click", () => {
			const f = readFindForm();
			const err = validateFindForm(f);
			if (err) {
				document.getElementById("findDetailError").textContent = err;
				return;
			}
			addFindCardToCollection();
			document.getElementById("findCardDialog").close();
		});
	}

	// ---------- Nytt salg (cards from the collection and/or new cards from search) ----------

	function saleRowMultiplier(row) {
		if (row.price == null || row.price <= 0 || row.soldPrice == null) return null;
		return row.soldPrice / row.price;
	}

	function saleItemRowHTML(r) {
		const sub = r.fromCollection
			? `<label class="sale-item-row-remove-chk"><input type="checkbox" class="si-remove-chk" data-row-id="${r.rowId}" ${r.removeFromCollection ? "checked" : ""}> Fjern fra samling (har ${r.maxQty ?? "?"} stk)</label>`
			: `<span class="muted" style="font-size: 12px">Nytt kort — legges ikke i samlingen</span>`;
		return `
			<div class="sale-item-row" data-row-id="${r.rowId}">
				<div class="sale-item-row-head">
					<span>${escapeHTML(r.name)} <span class="muted">${escapeHTML(r.set || "")} · #${escapeHTML(r.no || "")}</span></span>
					<button type="button" class="link-btn sale-item-remove" data-row-id="${r.rowId}">Fjern</button>
				</div>
				<div class="sale-item-row-fields">
					<label>Antall<input type="number" class="si-qty" min="1" step="1" value="${r.qty}" data-row-id="${r.rowId}"></label>
					<label>Markedspris/stk (kr)<input type="number" class="si-market" min="0" step="0.01" value="${r.price ?? ""}" data-row-id="${r.rowId}"></label>
					<label>Salgspris/stk (kr)<input type="number" class="si-sold" min="0" step="0.01" value="${r.soldPrice ?? ""}" data-row-id="${r.rowId}"></label>
				</div>
				${sub}
				<div class="sale-item-row-calc muted" id="calc-${r.rowId}"></div>
			</div>`;
	}

	function updateSaleRowCalc(row) {
		const el = document.getElementById(`calc-${row.rowId}`);
		if (!el) return;
		const lineSold = (row.soldPrice || 0) * row.qty;
		const lineProfit = ((row.soldPrice || 0) - (row.price || 0)) * row.qty;
		const mult = saleRowMultiplier(row);
		const parts = [`Sum: ${fmtMoney2(lineSold)}`, `Fortjeneste (marked): ${fmtMoney2(lineProfit)}`];
		if (mult != null) parts.push(`${mult.toFixed(2)}x markedsverdi`);
		if (hasCost(row) && row.soldPrice != null)
			parts.push(`Fortjeneste (kostpris): ${fmtMoney2((row.soldPrice - row.cost) * row.qty)}`);
		el.textContent = parts.join(" · ");
	}

	function updateNewSaleSummary() {
		let totalSold = 0;
		let totalMarket = 0;
		let totalQty = 0;
		newSaleItems.forEach((r) => {
			totalSold += (r.soldPrice || 0) * r.qty;
			totalMarket += (r.price || 0) * r.qty;
			totalQty += r.qty;
		});
		document.getElementById("newSaleItemCount").textContent = totalQty
			? `— ${totalQty} kort lagt til (${newSaleItems.length} ${newSaleItems.length === 1 ? "rad" : "rader"})`
			: "";

		document.getElementById("newSaleTotalPrice").textContent = fmtMoney2(totalSold);
		document.getElementById("newSaleTotalMarket").textContent = fmtMoney2(totalMarket);
		const profitEl = document.getElementById("newSaleTotalProfit");
		const profit = totalSold - totalMarket;
		profitEl.textContent = fmtMoney2(profit);
		profitEl.className = gainClass(profit);

		const costed = newSaleItems.filter((r) => hasCost(r) && r.soldPrice != null);
		const costEl = document.getElementById("newSaleTotalCostProfit");
		const costProfit = costed.reduce((sum, r) => sum + (r.soldPrice - r.cost) * r.qty, 0);
		const costedQty = costed.reduce((sum, r) => sum + r.qty, 0);
		costEl.textContent = costed.length
			? `${fmtMoney2(costProfit)}${costedQty < totalQty ? ` (${costedQty} av ${totalQty} kort)` : ""}`
			: "–";
		costEl.className = costed.length ? gainClass(costProfit) : "";

		const targetRaw = document.getElementById("distributeTotal").value.trim();
		const diffEl = document.getElementById("newSaleDiff");
		if (targetRaw === "") {
			diffEl.textContent = "";
			diffEl.className = "import-status";
		} else {
			const target = parseFloat(targetRaw.replace(",", "."));
			if (isNaN(target)) {
				diffEl.textContent = "";
			} else {
				const diff = target - totalSold;
				if (Math.abs(diff) < 0.005) {
					diffEl.textContent = `Summen stemmer med oppgitt total (${fmtMoney2(target)}).`;
					diffEl.className = "import-status ok";
				} else {
					diffEl.textContent = `Differanse: ${fmtMoney2(diff)} (oppgitt total ${fmtMoney2(target)}, nåværende sum ${fmtMoney2(totalSold)}).`;
					diffEl.className = "import-status";
				}
			}
		}
	}

	function renderNewSaleItems() {
		const el = document.getElementById("newSaleItems");
		el.innerHTML = newSaleItems.length
			? newSaleItems.map(saleItemRowHTML).join("")
			: `<p class="muted">Ingen kort lagt til ennå. Søk ovenfor for å legge til.</p>`;
		newSaleItems.forEach(updateSaleRowCalc);
		updateNewSaleSummary();
	}

	// Every whitespace-separated word must match somewhere on the card, so
	// "charizard 004/102" or "pikachu base" finds the card too.
	function searchCollectionForSale(query) {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		return state.cards
			.filter((c) => {
				const hay = [c.name, c.set, c.no, c.rarity, c.variant, c.pf]
					.map((v) => (v || "").toLowerCase())
					.join(" ");
				return words.every((w) => hay.includes(w));
			})
			.slice(0, 8);
	}

	function renderSaleCollectionResults(results) {
		const el = document.getElementById("saleCollectionResults");
		el.innerHTML = results.length
			? results
					.map(
						(c) => `
				<div class="find-result sale-result" data-kind="collection" data-id="${escapeHTML(c.id)}">
					<span class="find-result-noimg" aria-hidden="true"></span>
					<span class="find-result-info">
						<span class="find-result-name">${escapeHTML(c.name)}</span>
						<span class="find-result-sub">${escapeHTML(c.set)} · #${escapeHTML(c.no)} · ${c.qty} stk · pris ${fmtMoney2(c.price)}</span>
					</span>
					<button type="button" class="btn-sm sale-add-btn" data-kind="collection" data-id="${escapeHTML(c.id)}">Legg til</button>
				</div>`,
					)
					.join("")
			: `<p class="muted" style="font-size: 12.5px">Ingen treff i samlingen.</p>`;
	}

	// Splits a combined "navn 064/128" query into a name part and a trailing
	// number part, same heuristic spirit as the TCGdex add-card dialog.
	function splitNameAndNumber(query) {
		const m = query.match(/^(.*?)\s*(\d{1,4}[A-Za-z]*(?:\s*\/\s*\d+)?)\s*$/);
		if (!m) return { name: query.trim(), no: "" };
		return { name: m[1].trim(), no: m[2].trim() };
	}

	function fillSaleApiDetailSubtexts(results) {
		window.KB.tcgdex
			.mapWithConcurrency(results, 4, (r) =>
				window.KB.tcgdex
					.getCardDetail(r.id)
					.then((detail) => ({ id: r.id, detail }))
					.catch((error) => ({ id: r.id, error })),
			)
			.then((resolved) => {
				resolved.forEach((res) => {
					if (!res) return;
					const sub = document.querySelector(`[data-sale-detail-for="${res.id}"]`);
					if (!sub) return;
					if (res.detail) {
						const d = res.detail;
						const official = d.set && d.set.cardCount && d.set.cardCount.official;
						const no = official ? `${d.localId}/${official}` : d.localId;
						sub.textContent = `${d.set ? d.set.name : "Ukjent sett"} · #${no}${d.rarity ? " · " + d.rarity : ""}`;
					} else {
						sub.textContent = "sett utilgjengelig";
					}
				});
			});
	}

	function renderSaleApiResults(results) {
		const el = document.getElementById("saleApiResults");
		el.innerHTML = results.length
			? results
					.map((r) => {
						const img = r.image
							? `<img src="${escapeHTML(r.image + "/low.webp")}" alt="${escapeHTML(r.name)}" loading="lazy">`
							: `<span class="find-result-noimg" aria-hidden="true"></span>`;
						return `
				<div class="find-result sale-result" data-kind="api" data-id="${escapeHTML(r.id)}">
					${img}
					<span class="find-result-info">
						<span class="find-result-name">${escapeHTML(r.name)}</span>
						<span class="find-result-sub mono" data-sale-detail-for="${escapeHTML(r.id)}">#${escapeHTML(r.localId)} · henter sett …</span>
					</span>
					<button type="button" class="btn-sm sale-add-btn" data-kind="api" data-id="${escapeHTML(r.id)}">Legg til</button>
				</div>`;
					})
					.join("")
			: `<p class="muted" style="font-size: 12.5px">Ingen treff fra kortsøket.</p>`;
		fillSaleApiDetailSubtexts(results);
	}

	let saleSearchController = null;
	let saleSearchDebounceTimer = null;

	// Collection first; TCGdex only runs automatically when the collection
	// has no match (or on demand via the "Søk i kortdatabasen" button).
	function runSaleSearch() {
		const query = document.getElementById("newSaleSearchInput").value.trim();
		const statusEl = document.getElementById("saleSearchStatus");
		if (saleSearchController) saleSearchController.abort();
		statusEl.textContent = "";
		statusEl.className = "import-status";

		if (!query) {
			document.getElementById("saleCollectionResults").innerHTML = "";
			document.getElementById("saleApiResults").innerHTML = "";
			return;
		}

		const collectionHits = searchCollectionForSale(query);
		renderSaleCollectionResults(collectionHits);

		if (collectionHits.length) {
			document.getElementById("saleApiResults").innerHTML =
				`<button type="button" class="btn-sm" id="saleApiSearchBtn">Søk i kortdatabasen</button>`;
			return;
		}
		runSaleApiSearch(query);
	}

	function runSaleApiSearch(query) {
		const statusEl = document.getElementById("saleSearchStatus");
		if (saleSearchController) saleSearchController.abort();
		document.getElementById("saleApiResults").innerHTML = "";

		const { name, no } = splitNameAndNumber(query);
		const searchName = name || query;
		statusEl.textContent = "Søker i kortdatabasen…";
		statusEl.className = "import-status";
		saleSearchController = new AbortController();
		window.KB.tcgdex
			.searchCards(searchName, { signal: saleSearchController.signal })
			.then((rows) => {
				let filtered = rows;
				if (no) {
					const num = parseInt(no, 10);
					if (!isNaN(num)) filtered = rows.filter((r) => parseInt(r.localId, 10) === num);
				}
				statusEl.textContent = "";
				renderSaleApiResults(filtered.slice(0, 8));
			})
			.catch((err) => {
				if (err.name === "AbortError") return;
				statusEl.textContent =
					err.status === 429
						? "For mange forespørsler mot TCGdex akkurat nå. Prøv igjen om litt."
						: "Kunne ikke nå TCGdex for kortsøket. Sjekk nettforbindelsen.";
				statusEl.className = "import-status err";
				document.getElementById("saleApiResults").innerHTML = "";
			});
	}

	function addCollectionCardToSale(cardId) {
		const existing = newSaleItems.find((r) => r.fromCollection && r.id === cardId);
		if (existing) {
			existing.qty += 1;
			renderNewSaleItems();
			return;
		}
		const card = state.cards.find((c) => c.id === cardId);
		if (!card) return;
		newSaleItems.unshift({
			rowId: uid(),
			id: card.id,
			pf: card.pf,
			set: card.set,
			name: card.name,
			no: card.no,
			rarity: card.rarity,
			variant: card.variant,
			cond: card.cond,
			added: card.added,
			qty: 1,
			price: card.price,
			cost: card.cost,
			soldPrice: null,
			fromCollection: true,
			removeFromCollection: true,
			maxQty: card.qty,
		});
		renderNewSaleItems();
	}

	function addApiCardToSale(tcgId) {
		const existing = newSaleItems.find((r) => !r.fromCollection && r.id === tcgId);
		if (existing) {
			existing.qty += 1;
			renderNewSaleItems();
			return;
		}
		Promise.all([
			window.KB.tcgdex.getCardDetail(tcgId),
			window.KB.tcgdex.getUsdNokRate(),
			window.KB.tcgdex.getEurNokRate(),
		])
			.then(([detail, usdRate, eurRate]) => {
				const official = detail.set && detail.set.cardCount && detail.set.cardCount.official;
				const no = official ? `${detail.localId}/${official}` : detail.localId;
				const variants = window.KB.tcgdex.priceByVariant(detail);
				let variantLabel = "Normal";
				let marketPrice = null;
				if (variants.length) {
					const withPrice =
						variants.find((v) => (v.usd != null && usdRate) || (v.eur != null && eurRate)) ||
						variants[0];
					variantLabel = withPrice.label;
					if (withPrice.usd != null && usdRate) marketPrice = withPrice.usd * usdRate;
					else if (withPrice.eur != null && eurRate) marketPrice = withPrice.eur * eurRate;
				}
				newSaleItems.unshift({
					rowId: uid(),
					id: tcgId,
					pf: "",
					set: detail.set ? detail.set.name : "",
					name: detail.name,
					no,
					rarity: detail.rarity || "",
					variant: variantLabel,
					cond: "Near Mint",
					added: todayLocalISO(),
					qty: 1,
					price: marketPrice,
					soldPrice: null,
					fromCollection: false,
					removeFromCollection: false,
					maxQty: null,
				});
				renderNewSaleItems();
			})
			.catch(() => {
				const statusEl = document.getElementById("saleSearchStatus");
				statusEl.textContent = "Kunne ikke hente dette kortet. Prøv igjen.";
				statusEl.className = "import-status err";
			});
	}

	function openNewSaleDialog(editSaleId) {
		editingSaleId = editSaleId || null;
		newSaleItems = [];
		document.getElementById("newSaleError").textContent = "";
		document.getElementById("newSaleSearchInput").value = "";
		document.getElementById("saleSearchStatus").textContent = "";
		document.getElementById("saleCollectionResults").innerHTML = "";
		document.getElementById("saleApiResults").innerHTML = "";
		document.getElementById("distributeTotal").value = "";

		if (editingSaleId) {
			const sale = state.sales.find((s) => s.id === editingSaleId);
			if (sale) {
				document.getElementById("newSaleDialogTitle").textContent = "Rediger salg";
				document.getElementById("newSaleSubmitBtn").textContent = isSoldSale(sale)
					? "Lagre endringer"
					: "Merk som solgt";
				document.getElementById("newSaleDate").value = sale.date || todayLocalISO();
				document.getElementById("newSalePlatform").value = PLATFORMS.includes(sale.platform)
					? sale.platform
					: PLATFORMS[0];
				document.getElementById("newSaleNote").value = sale.note || "";
				editingSaleShipping = sale.shipping != null ? sale.shipping : null;

				const totalMarket = sale.items.reduce((sum, i) => sum + (i.price || 0) * i.qty, 0);
				const totalQty = sale.items.reduce((sum, i) => sum + i.qty, 0) || 1;
				newSaleItems = sale.items.map((i) => {
					let soldPrice = i.soldPrice;
					if (soldPrice == null) {
						// Legacy sale: approximate a per-item sold price from the sale total.
						const lineMarket = (i.price || 0) * i.qty;
						soldPrice =
							totalMarket > 0
								? Math.round(((lineMarket / totalMarket) * sale.price) / i.qty * 100) / 100
								: Math.round((sale.price / totalQty) * 100) / 100;
					}
					const card = state.cards.find((c) => c.id === i.id);
					return {
						rowId: uid(),
						id: i.id,
						pf: i.pf,
						set: i.set,
						name: i.name,
						no: i.no,
						rarity: i.rarity,
						variant: i.variant,
						cond: i.cond,
						added: i.added,
						qty: i.qty,
						price: i.price,
						cost: i.cost,
						soldPrice,
						fromCollection: i.fromCollection !== false,
						removeFromCollection: i.removeFromCollection !== false,
						maxQty: card ? card.qty + (i.fromCollection !== false && i.removeFromCollection !== false ? i.qty : 0) : null,
					};
				});
				// sale.items is stored oldest-added-first; show newest first, same as
				// newly-added cards (addCollectionCardToSale/addApiCardToSale unshift).
				newSaleItems.reverse();
			}
		} else {
			document.getElementById("newSaleDialogTitle").textContent = "Nytt salg";
			document.getElementById("newSaleSubmitBtn").textContent = "Merk som solgt";
			document.getElementById("newSaleDate").value = todayLocalISO();
			document.getElementById("newSalePlatform").value = PLATFORMS[0];
			document.getElementById("newSaleNote").value = "";
			editingSaleShipping = null;
		}

		renderNewSaleItems();
		document.getElementById("newSaleDialog").showModal();
	}

	// Opens a fresh "Nytt salg" dialog with the given collection cards already
	// added as rows — what Samling's "Selg"/"Selg valgte" buttons use.
	function openNewSaleDialogWithCards(cardIds) {
		openNewSaleDialog(null);
		cardIds.forEach((id) => addCollectionCardToSale(id));
	}

	function distributeSaleTotal() {
		const raw = document.getElementById("distributeTotal").value.trim();
		const target = parseFloat(raw.replace(",", "."));
		if (isNaN(target) || !newSaleItems.length) return;
		const totalMarket = newSaleItems.reduce((sum, r) => sum + (r.price || 0) * r.qty, 0);
		let allocated = 0;
		if (totalMarket > 0) {
			newSaleItems.forEach((r) => {
				const lineMarket = (r.price || 0) * r.qty;
				const lineShare = (lineMarket / totalMarket) * target;
				r.soldPrice = Math.round((lineShare / r.qty) * 100) / 100;
				allocated += r.soldPrice * r.qty;
			});
		} else {
			const totalQty = newSaleItems.reduce((sum, r) => sum + r.qty, 0) || 1;
			const perUnit = Math.round((target / totalQty) * 100) / 100;
			newSaleItems.forEach((r) => {
				r.soldPrice = perUnit;
				allocated += perUnit * r.qty;
			});
		}
		// Nudge the last row so the allocated sum ties out exactly with the target.
		const remainder = Math.round((target - allocated) * 100) / 100;
		if (Math.abs(remainder) >= 0.01) {
			const last = newSaleItems[newSaleItems.length - 1];
			last.soldPrice = Math.round(((last.soldPrice * last.qty + remainder) / last.qty) * 100) / 100;
		}
		renderNewSaleItems();
	}

	function initNewSaleDialog() {
		document.getElementById("newSaleSearchInput").addEventListener("input", () => {
			clearTimeout(saleSearchDebounceTimer);
			saleSearchDebounceTimer = setTimeout(runSaleSearch, 300);
		});

		document.getElementById("saleCollectionResults").addEventListener("click", (e) => {
			const btn = e.target.closest(".sale-add-btn");
			if (btn) addCollectionCardToSale(btn.dataset.id);
		});
		document.getElementById("saleApiResults").addEventListener("click", (e) => {
			if (e.target.closest("#saleApiSearchBtn")) {
				const query = document.getElementById("newSaleSearchInput").value.trim();
				if (query) runSaleApiSearch(query);
				return;
			}
			const btn = e.target.closest(".sale-add-btn");
			if (btn) addApiCardToSale(btn.dataset.id);
		});

		document.getElementById("newSaleItems").addEventListener("input", (e) => {
			const rowId = e.target.dataset.rowId;
			if (!rowId) return;
			const row = newSaleItems.find((r) => r.rowId === rowId);
			if (!row) return;
			if (e.target.classList.contains("si-qty")) {
				row.qty = Math.max(1, parseInt(e.target.value, 10) || 1);
			} else if (e.target.classList.contains("si-market")) {
				const v = e.target.value.trim();
				row.price = v === "" ? null : parseFloat(v.replace(",", "."));
			} else if (e.target.classList.contains("si-sold")) {
				const v = e.target.value.trim();
				row.soldPrice = v === "" ? null : parseFloat(v.replace(",", "."));
			} else {
				return;
			}
			updateSaleRowCalc(row);
			updateNewSaleSummary();
		});
		document.getElementById("newSaleItems").addEventListener("change", (e) => {
			const row = newSaleItems.find((r) => r.rowId === e.target.dataset.rowId);
			if (!row) return;
			if (e.target.classList.contains("si-remove-chk")) {
				row.removeFromCollection = e.target.checked;
			}
		});
		document.getElementById("newSaleItems").addEventListener("click", (e) => {
			const btn = e.target.closest(".sale-item-remove");
			if (!btn) return;
			newSaleItems = newSaleItems.filter((r) => r.rowId !== btn.dataset.rowId);
			renderNewSaleItems();
		});

		document.getElementById("distributeTotal").addEventListener("input", updateNewSaleSummary);
		document.getElementById("distributeBtn").addEventListener("click", distributeSaleTotal);

		document.getElementById("newSaleCancelBtn").addEventListener("click", () => {
			document.getElementById("newSaleDialog").close();
		});

		function saveNewSale(status) {
			const errEl = document.getElementById("newSaleError");
			if (!newSaleItems.length) {
				errEl.textContent = "Legg til minst ett kort.";
				return;
			}
			for (const r of newSaleItems) {
				if (isNaN(r.qty) || r.qty < 1) {
					errEl.textContent = `Ugyldig antall for ${r.name}.`;
					return;
				}
				if (r.soldPrice == null || isNaN(r.soldPrice) || r.soldPrice < 0) {
					errEl.textContent = `Oppgi en gyldig salgspris for ${r.name}.`;
					return;
				}
			}

			const date = document.getElementById("newSaleDate").value || todayLocalISO();
			const platform = document.getElementById("newSalePlatform").value;
			const note = document.getElementById("newSaleNote").value.trim();

			const items = newSaleItems.map((r) => ({
				id: r.id,
				pf: r.pf,
				set: r.set,
				name: r.name,
				no: r.no,
				rarity: r.rarity,
				variant: r.variant,
				cond: r.cond,
				added: r.added,
				qty: r.qty,
				price: round2(r.price),
				soldPrice: round2(r.soldPrice),
				fromCollection: r.fromCollection,
				removeFromCollection: r.fromCollection ? !!r.removeFromCollection : false,
				...(hasCost(r) ? { cost: r.cost } : {}),
			}));
			const totalPrice = items.reduce((sum, i) => sum + i.soldPrice * i.qty, 0);

			const sale = {
				id: editingSaleId || uid(),
				date,
				title: saleTitle(items),
				platform,
				note,
				price: totalPrice,
				shipping: editingSaleShipping,
				status,
				items,
			};

			mutate((s) => {
				if (editingSaleId) {
					const old = s.sales.find((x) => x.id === editingSaleId);
					// Only undo a stock effect that actually happened — a draft never
					// removed anything, so there's nothing to restore for one.
					if (old && isSoldSale(old)) restoreSaleStock(s, old);
					s.sales = s.sales.filter((x) => x.id !== editingSaleId);
				}
				// Removing from the collection only happens once a sale is marked
				// sold, never while it's still a draft (e.g. cards being packed).
				if (status === "sold") removeSaleStock(s, sale);
				s.sales.push(sale);
			});

			editingSaleId = null;
			document.getElementById("newSaleDialog").close();
		}

		document.getElementById("newSaleForm").addEventListener("submit", (e) => {
			e.preventDefault();
			saveNewSale("sold");
		});
		document.getElementById("newSaleDraftBtn").addEventListener("click", () => {
			saveNewSale("draft");
		});
	}

	// ---------- render: Salg ----------

	// Newest date first; same-date sales are ordered by when they were last
	// added/edited (sales[] is append-order, so reversing before the stable
	// sort keeps that recency within a tied date instead of leaving oldest-
	// added-today on top).
	function sortSalesNewestFirst(sales) {
		return [...sales].reverse().sort((a, b) => new Date(b.date) - new Date(a.date));
	}

	// Matches on sold card names first (the common case: "did I sell my X?"),
	// falling back to the sale title/note so manual (cardless) sales stay
	// searchable too.
	function filteredSales() {
		const q = document.getElementById("saleSearchInput").value.trim().toLowerCase();
		if (!q) return state.sales;
		return state.sales.filter(
			(s) =>
				s.items.some((i) => i.name.toLowerCase().includes(q)) ||
				s.title.toLowerCase().includes(q) ||
				(s.note || "").toLowerCase().includes(q),
		);
	}

	function renderSalg() {
		const sorted = sortSalesNewestFirst(filteredSales());
		const list = document.getElementById("salesList");
		if (!sorted.length) {
			list.innerHTML = state.sales.length
				? `<p class="muted">Ingen salg matcher søket.</p>`
				: `<p class="muted">Ingen salg registrert.</p>`;
			return;
		}
		list.innerHTML = sorted
			.map((s) => {
				const draft = !isSoldSale(s);
				const profit = s.items.length ? saleOverMarket(s) : null;
				const cr = draft ? null : saleCostResult(s);
				const costLine =
					cr && cr.known
						? `<span class="${gainClass(cr.profit)}"> · Fortjeneste (kostpris): ${fmtMoney2(cr.profit)}${cr.known < cr.total ? ` (${cr.known} av ${cr.total} kort)` : ""}</span>`
						: "";
				const itemsLine = s.items.length
					? s.items.map((i) => `${escapeHTML(i.name)} ×${i.qty}`).join(", ")
					: "(salg uten kort)";
				const metaBits = [fmtDate(s.date), s.platform];
				if (s.shipping) metaBits.push(`frakt ${fmtMoney2(s.shipping)}`);
				if (s.note) metaBits.push(s.note);
				return `
				<div class="sale-card ${draft ? "sale-card-draft" : ""}" data-sale-id="${escapeHTML(s.id)}">
					<div class="sale-head">
						<span class="sale-title">${draft ? `<span class="chip chip-draft">Kladd</span> ` : ""}${escapeHTML(s.title)}</span>
						<span class="sale-price mono">${fmtMoney0(s.price)}</span>
					</div>
					<div class="sale-meta">${metaBits.map(escapeHTML).join(" · ")}</div>
					<div class="sale-items">${itemsLine}</div>
					<div class="sale-foot">
						<span>
							<span class="${profit == null ? "muted" : gainClass(profit)}">${draft ? "Ikke bekreftet solgt enda" : profit == null ? "salg uten kort" : "Fortjeneste (marked): " + fmtMoney2(profit)}</span>${costLine}
						</span>
						<div class="sale-actions">
							<button type="button" class="btn-sm toggle-status-btn" data-id="${escapeHTML(s.id)}">${draft ? "Merk som solgt" : "Merk som kladd"}</button>
							${draft ? `<button type="button" class="btn-sm export-draft-btn" data-id="${escapeHTML(s.id)}">Eksporter JSON</button>` : ""}
							<button type="button" class="btn-sm edit-sale-btn" data-id="${escapeHTML(s.id)}">Rediger</button>
							<button type="button" class="btn-sm undo-sale-btn" data-id="${escapeHTML(s.id)}">Angre salg</button>
							<button type="button" class="btn-sm danger delete-sale-btn" data-id="${escapeHTML(s.id)}">Slett fra loggen</button>
						</div>
					</div>
				</div>`;
			})
			.join("");
	}

	function undoSale(saleId) {
		mutate((s) => {
			const sale = s.sales.find((x) => x.id === saleId);
			if (!sale) return;
			// A draft never removed anything, so there's nothing to restore.
			if (isSoldSale(sale)) restoreSaleStock(s, sale);
			s.sales = s.sales.filter((x) => x.id !== saleId);
		});
	}

	function deleteSaleFromLog(saleId) {
		mutate((s) => {
			s.sales = s.sales.filter((x) => x.id !== saleId);
		});
	}

	function openManualSaleDialog(editSaleId) {
		editingManualSaleId = editSaleId || null;
		document.getElementById("manualSaleForm").reset();
		document.getElementById("manualSaleError").textContent = "";
		if (editingManualSaleId) {
			const sale = state.sales.find((x) => x.id === editingManualSaleId);
			if (sale) {
				document.getElementById("manualSaleDialogTitle").textContent = "Rediger salg";
				document.getElementById("manualSaleDesc").value = sale.title;
				document.getElementById("manualSalePrice").value = sale.price;
				document.getElementById("manualSaleDate").value = sale.date;
				document.getElementById("manualSalePlatform").value = PLATFORMS.includes(sale.platform)
					? sale.platform
					: PLATFORMS[0];
			}
		} else {
			document.getElementById("manualSaleDialogTitle").textContent = "Legg til salg uten kort";
			document.getElementById("manualSaleDate").value = todayLocalISO();
			document.getElementById("manualSalePlatform").value = PLATFORMS[0];
		}
		document.getElementById("manualSaleDialog").showModal();
	}

	function exportDraftJSON(saleId) {
		const sale = state.sales.find((x) => x.id === saleId);
		if (!sale) return;
		const shortId = sale.id.replace(/[^a-z0-9]/gi, "").slice(0, 8);
		downloadFile(
			`kortbok-kladd-${sale.date}-${shortId}.json`,
			JSON.stringify(sale, null, 2),
			"application/json",
		);
	}

	function initSalgEvents() {
		document.getElementById("saleSearchInput").addEventListener("input", renderSalg);

		document.getElementById("salesList").addEventListener("click", async (e) => {
			const undoBtn = e.target.closest(".undo-sale-btn");
			const delBtn = e.target.closest(".delete-sale-btn");
			const editBtn = e.target.closest(".edit-sale-btn");
			const toggleBtn = e.target.closest(".toggle-status-btn");
			const exportBtn = e.target.closest(".export-draft-btn");
			if (undoBtn) {
				const ok = await confirmDialog(
					"Angre dette salget? Kortene legges tilbake i samlingen.",
				);
				if (ok) undoSale(undoBtn.dataset.id);
			} else if (delBtn) {
				const ok = await confirmDialog(
					"Slette dette salget fra loggen? Kortene legges ikke tilbake.",
				);
				if (ok) deleteSaleFromLog(delBtn.dataset.id);
			} else if (editBtn) {
				const sale = state.sales.find((x) => x.id === editBtn.dataset.id);
				if (!sale) return;
				if (sale.items.length) openNewSaleDialog(sale.id);
				else openManualSaleDialog(sale.id);
			} else if (toggleBtn) {
				mutate((s) => {
					const sale = s.sales.find((x) => x.id === toggleBtn.dataset.id);
					if (!sale) return;
					if (isSoldSale(sale)) {
						// Sold -> draft: the removal already happened, so undo it.
						restoreSaleStock(s, sale);
						sale.status = "draft";
					} else {
						// Draft -> sold: this is the moment the collection is updated.
						removeSaleStock(s, sale);
						sale.status = "sold";
					}
				});
			} else if (exportBtn) {
				exportDraftJSON(exportBtn.dataset.id);
			}
		});

		document.getElementById("newSaleBtn").addEventListener("click", () => {
			openNewSaleDialog(null);
		});

		document
			.getElementById("addManualSaleBtn")
			.addEventListener("click", () => openManualSaleDialog(null));

		document
			.getElementById("manualSaleCancelBtn")
			.addEventListener("click", () => {
				document.getElementById("manualSaleDialog").close();
			});

		document
			.getElementById("manualSaleForm")
			.addEventListener("submit", (e) => {
				e.preventDefault();
				const desc = document.getElementById("manualSaleDesc").value.trim();
				const price = parseFloat(
					document.getElementById("manualSalePrice").value.replace(",", "."),
				);
				const date =
					document.getElementById("manualSaleDate").value || todayLocalISO();
				const platform = document.getElementById("manualSalePlatform").value;

				if (!desc || isNaN(price)) {
					document.getElementById("manualSaleError").textContent =
						"Oppgi beskrivelse og en gyldig pris.";
					return;
				}

				mutate((s) => {
					const saleData = {
						id: editingManualSaleId || uid(),
						date,
						title: desc,
						platform,
						note: "",
						price,
						items: [],
					};
					if (editingManualSaleId) {
						s.sales = s.sales.filter((x) => x.id !== editingManualSaleId);
					}
					s.sales.push(saleData);
				});
				editingManualSaleId = null;
				document.getElementById("manualSaleDialog").close();
			});
	}

	// ---------- render: Kjøp ----------

	function renderKjop() {
		const total = purchasesTotal();
		document.getElementById("purchaseSummary").textContent = state.purchases.length
			? `${state.purchases.length} kjøp · totalt ${fmtMoney0(total)}`
			: "";
		const list = document.getElementById("purchaseList");
		if (!state.purchases.length) {
			list.innerHTML = `<p class="muted">Ingen kjøp registrert.</p>`;
			return;
		}
		list.innerHTML = sortSalesNewestFirst(state.purchases)
			.map(
				(p) => `
				<div class="sale-card" data-purchase-id="${escapeHTML(p.id)}">
					<div class="sale-head">
						<span class="sale-title">${escapeHTML(p.note || "Kjøp")}</span>
						<span class="sale-price mono">${fmtMoney0(p.amount)}</span>
					</div>
					<div class="sale-foot">
						<span class="sale-meta">${fmtDate(p.date)}</span>
						<div class="sale-actions">
							<button type="button" class="btn-sm edit-purchase-btn" data-id="${escapeHTML(p.id)}">Rediger</button>
							<button type="button" class="btn-sm danger delete-purchase-btn" data-id="${escapeHTML(p.id)}">Slett</button>
						</div>
					</div>
				</div>`,
			)
			.join("");
	}

	function openPurchaseDialog(editId) {
		editingPurchaseId = editId || null;
		document.getElementById("purchaseForm").reset();
		document.getElementById("purchaseError").textContent = "";
		const p = editingPurchaseId && state.purchases.find((x) => x.id === editingPurchaseId);
		document.getElementById("purchaseDialogTitle").textContent = p
			? "Rediger kjøp"
			: "Legg til kjøp";
		document.getElementById("purchaseAmount").value = p ? p.amount : "";
		document.getElementById("purchaseDate").value = p ? p.date : todayLocalISO();
		document.getElementById("purchaseNote").value = p ? p.note || "" : "";
		document.getElementById("purchaseDialog").showModal();
	}

	function initKjopEvents() {
		document
			.getElementById("addPurchaseBtn")
			.addEventListener("click", () => openPurchaseDialog(null));

		document.getElementById("purchaseCancelBtn").addEventListener("click", () => {
			document.getElementById("purchaseDialog").close();
		});

		document.getElementById("purchaseList").addEventListener("click", async (e) => {
			const editBtn = e.target.closest(".edit-purchase-btn");
			const delBtn = e.target.closest(".delete-purchase-btn");
			if (editBtn) {
				openPurchaseDialog(editBtn.dataset.id);
			} else if (delBtn) {
				const ok = await confirmDialog("Slette dette kjøpet?");
				if (!ok) return;
				mutate((s) => {
					s.purchases = s.purchases.filter((x) => x.id !== delBtn.dataset.id);
				});
			}
		});

		document.getElementById("purchaseForm").addEventListener("submit", (e) => {
			e.preventDefault();
			const amount = parseFloat(
				document.getElementById("purchaseAmount").value.replace(",", "."),
			);
			const date = document.getElementById("purchaseDate").value || todayLocalISO();
			const note = document.getElementById("purchaseNote").value.trim();
			if (isNaN(amount) || amount < 0) {
				document.getElementById("purchaseError").textContent = "Oppgi et gyldig beløp.";
				return;
			}
			mutate((s) => {
				const existing = editingPurchaseId && s.purchases.find((x) => x.id === editingPurchaseId);
				if (existing) Object.assign(existing, { amount, date, note });
				else s.purchases.push({ id: uid(), date, amount, note });
			});
			editingPurchaseId = null;
			document.getElementById("purchaseDialog").close();
		});
	}

	// ---------- render: Import og data ----------

	const PRICE_HISTORY_LIMIT = 12; // keep the last N import snapshots, oldest dropped first

	// Diffs this import's rows against the most recent stored snapshot (one
	// entry per past import, each a map of card id -> price at that time).
	// Only cards present in both snapshots can be compared; a card new to
	// this import has nothing to diff against and is silently skipped.
	function computePriceChanges(rows) {
		const history = state.priceHistory || [];
		if (!history.length) return null;
		const prevSnapshot = history[history.length - 1];
		const prev = prevSnapshot.prices;
		let up = 0,
			down = 0,
			unchanged = 0;
		const changes = [];
		rows.forEach((r) => {
			const prevPrice = prev[r.id];
			if (prevPrice == null) return;
			const diff = r.price - prevPrice;
			if (diff > 0.005) up++;
			else if (diff < -0.005) down++;
			else unchanged++;
			if (Math.abs(diff) > 0.005) {
				changes.push({ name: r.name, no: r.no, prevPrice, price: r.price, diff });
			}
		});
		if (!up && !down && !unchanged) return null;
		changes.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
		return { up, down, unchanged, changes, sinceDate: prevSnapshot.date };
	}

	// Latest sale date per card id, across every sale (draft or sold) that
	// has that id in its items — used to tell "this CSV row is a stale
	// re-export of a card I already sold" apart from "I sold this card and
	// then bought another copy of the exact same card afterwards".
	function latestSaleDateById() {
		const map = new Map();
		state.sales.forEach((s) => {
			s.items.forEach((i) => {
				const prev = map.get(i.id);
				if (!prev || new Date(s.date) > new Date(prev)) map.set(i.id, s.date);
			});
		});
		return map;
	}

	// True when a CSV row's "Date Added" is strictly after the most recent
	// sale of that same card id — i.e. this copy was added to Collectr after
	// the old one was sold, so it's a genuine repurchase, not the same
	// inventory resurfacing in a stale export.
	function isRebuyAfterSale(r, saleDatesById) {
		const saleDate = saleDatesById.get(r.id);
		if (!saleDate || !r.added) return false;
		const added = new Date(r.added);
		const sold = new Date(saleDate);
		if (isNaN(added.getTime()) || isNaN(sold.getTime())) return false;
		return added.getTime() > sold.getTime();
	}

	// Choices made in the import preview, reset for each new file.
	let importUseCsvQty = new Set(); // row ids where the CSV may restore sold copies
	let importRemoveMissing = new Set(); // card ids missing from the file, to delete

	// Rows where the file has more copies than here, and copies of that card
	// have been sold (and removed) in this app: probably not yet updated in Collectr.
	function findSoldConflicts(rows) {
		const key = (c) => `${cardSoftKey(c)}|${(c.cond || "").toLowerCase()}`;
		const sold = new Map();
		state.sales.filter(isSoldSale).forEach((s) =>
			s.items.forEach((i) => {
				if (i.fromCollection === false || i.removeFromCollection === false) return;
				sold.set(key(i), (sold.get(key(i)) || 0) + i.qty);
			}),
		);
		return rows.flatMap((r) => {
			const card =
				state.cards.find((c) => c.id === r.id) ||
				state.cards.find((c) => cardSoftKey(c) === cardSoftKey(r));
			if (!card || r.qty <= card.qty || !sold.get(key(r))) return [];
			return [{ row: r, here: card.qty, sold: sold.get(key(r)) }];
		});
	}

	// Cards here that the file no longer has. Only portfolios present in the
	// file are checked, so a single-portfolio export doesn't flag the rest.
	function findMissingCards(rows) {
		const ids = new Set(rows.map((r) => r.id));
		const keys = new Set(rows.map(cardSoftKey));
		const pfs = new Set(rows.map((r) => r.pf));
		return state.cards.filter(
			(c) => pfs.has(c.pf) && !ids.has(c.id.replace(/#\d+$/, "")) && !keys.has(cardSoftKey(c)),
		);
	}

	function renderImportChoices(preview) {
		const label = (c) => `${escapeHTML(c.name)} #${escapeHTML(c.no)} · ${escapeHTML(c.set)}`;
		const item = (kind, id, checked, text) =>
			`<label class="import-choice"><input type="checkbox" data-kind="${kind}" data-id="${escapeHTML(id)}" ${checked ? "checked" : ""}> <span>${text}</span></label>`;
		let html = "";
		if (preview.conflicts.length) {
			html += `<p class="import-choice-title">Solgt her, men fortsatt i filen. Avkrysset = behold antallet her.</p>`;
			html += preview.conflicts
				.map((x) =>
					item("keep", x.row.id, !importUseCsvQty.has(x.row.id),
						`${label(x.row)}: ${x.here} her, ${x.row.qty} i filen (${x.sold} solgt)`),
				)
				.join("");
		}
		if (preview.missing.length) {
			html += `<p class="import-choice-title">${preview.missing.length} kort finnes her, men ikke i filen. Kryss av dem som skal fjernes.</p>`;
			html += `<button type="button" class="link-btn" id="importSelectMissingBtn">Velg alle</button>`;
			html += preview.missing
				.map((c) => item("remove", c.id, importRemoveMissing.has(c.id), `${label(c)} (${c.qty} stk)`))
				.join("");
		}
		document.getElementById("importChoices").innerHTML = html;
	}

	function initImportChoices() {
		const box = document.getElementById("importChoices");
		box.addEventListener("change", (e) => {
			const { kind, id } = e.target.dataset;
			if (kind === "keep") importUseCsvQty[e.target.checked ? "delete" : "add"](id);
			if (kind === "remove") importRemoveMissing[e.target.checked ? "add" : "delete"](id);
			renderImportPreview();
		});
		box.addEventListener("click", (e) => {
			if (e.target.id !== "importSelectMissingBtn") return;
			findMissingCards(lastParsed.rows).forEach((c) => importRemoveMissing.add(c.id));
			renderImportPreview();
		});
	}

	function computeImportPreview(parsed) {
		const includeSold = document.getElementById("includeSoldChk").checked;
		const addAsNewRow = document.getElementById("addAsNewRowChk").checked;
		const existingIds = new Set(state.cards.map((c) => c.id));
		// A card already in the collection under a different set spelling (e.g.
		// added by hand via TCGdex search) still counts as "already have it".
		const existingSoftKeys = new Set(state.cards.map(cardSoftKey));
		const cardsById = new Map(state.cards.map((c) => [c.id, c]));
		const cardsBySoftKey = new Map(state.cards.map((c) => [cardSoftKey(c), c]));
		const soldIds = new Set(
			state.sales.flatMap((s) => s.items.map((i) => i.id)),
		);
		const saleDatesById = latestSaleDateById();

		const toAdd = [];
		const toAddAsNew = [];
		// Existing cards: qty and pf are always resynced to match the CSV
		// (Collectr is the source of truth for how many you own and which
		// portfolio it's in), and price too.
		const toSyncExisting = [];
		let existingCount = 0;
		let skippedSold = 0;
		let rebought = 0;
		let pfMismatches = 0;

		parsed.rows.forEach((r) => {
			if (existingIds.has(r.id) || existingSoftKeys.has(cardSoftKey(r))) {
				existingCount++;
				if (addAsNewRow) {
					toAddAsNew.push(r);
				} else {
					toSyncExisting.push(r);
					const existingCard = cardsById.get(r.id) || cardsBySoftKey.get(cardSoftKey(r));
					if (existingCard && existingCard.pf !== r.pf) pfMismatches++;
				}
			} else if (soldIds.has(r.id) && !includeSold) {
				if (isRebuyAfterSale(r, saleDatesById)) {
					rebought++;
					toAdd.push(r);
				} else {
					skippedSold++;
				}
			} else {
				toAdd.push(r);
			}
		});

		return {
			fileCount: parsed.rows.length,
			toAdd,
			toAddAsNew,
			toSyncExisting,
			existingCount,
			skippedSold,
			rebought,
			pfMismatches,
			conflicts: addAsNewRow ? [] : findSoldConflicts(parsed.rows),
			missing: findMissingCards(parsed.rows),
		};
	}

	function renderImportPreview() {
		const box = document.getElementById("csvPreview");
		if (!lastParsed) {
			box.classList.add("hidden");
			document.getElementById("importBtn").classList.add("hidden");
			return;
		}
		box.classList.remove("hidden");
		const preview = computeImportPreview(lastParsed);
		const changes = computePriceChanges(lastParsed.rows);
		const changesHtml = changes
			? `
			<p>Pris siden forrige import (${fmtDate(changes.sinceDate)}): ${changes.up} opp, ${changes.down} ned, ${changes.unchanged} uendret.</p>
			${
				changes.changes.length
					? `<ul class="price-change-list">${changes.changes
							.slice(0, 5)
							.map(
								(c) =>
									`<li>${escapeHTML(c.name)}${c.no ? ` #${escapeHTML(c.no)}` : ""}: ${c.diff > 0 ? "+" : ""}${fmtMoney2(c.diff)} kr (${fmtMoney2(c.prevPrice)} → ${fmtMoney2(c.price)})</li>`,
							)
							.join("")}</ul>`
					: ""
			}
		`
			: "";
		document.getElementById("csvPreviewText").innerHTML = `
			<p>${preview.fileCount} kort i filen.</p>
			<p>${preview.toAdd.length} nye kort legges til${preview.rebought ? ` (${preview.rebought} av disse er kjøpt tilbake etter at de ble solgt)` : ""}.</p>
			<p>${preview.existingCount} kort finnes allerede${preview.toAddAsNew.length ? ` (${preview.toAddAsNew.length} legges til som egen rad)` : preview.toSyncExisting.length ? ` (${preview.toSyncExisting.length} får oppdatert antall og pris${preview.pfMismatches ? `, ${preview.pfMismatches} flyttes til riktig portefølje` : ""})` : ""}.</p>
			<p>${preview.skippedSold} kort hoppet over (solgt tidligere).</p>
			${changesHtml}
		`;
		renderImportChoices(preview);
		document.getElementById("importBtn").classList.toggle(
			"hidden",
			preview.toAdd.length === 0 &&
				preview.toAddAsNew.length === 0 &&
				preview.toSyncExisting.length === 0 &&
				importRemoveMissing.size === 0,
		);
	}

	function handleCsvFile(file) {
		const reader = new FileReader();
		reader.onload = () => {
			const result = window.KB.csv.parseCollectrCSV(reader.result);
			const resultBox = document.getElementById("importResult");
			if (result.error) {
				lastParsed = null;
				resultBox.textContent = result.error;
				resultBox.className = "import-status err";
				renderImportPreview();
				return;
			}
			lastParsed = result;
			importUseCsvQty = new Set();
			importRemoveMissing = new Set();
			resultBox.textContent = "";
			resultBox.className = "import-status";
			renderImportPreview();
		};
		reader.onerror = () => {
			document.getElementById("importResult").textContent =
				"Kunne ikke lese filen.";
			document.getElementById("importResult").className = "import-status err";
		};
		reader.readAsText(file);
	}

	function initImportEvents() {
		initImportChoices();
		const dropZone = document.getElementById("dropZone");
		const fileInput = document.getElementById("csvFileInput");

		dropZone.addEventListener("click", () => fileInput.click());
		dropZone.addEventListener("dragover", (e) => {
			e.preventDefault();
			dropZone.classList.add("drag-over");
		});
		dropZone.addEventListener("dragleave", () =>
			dropZone.classList.remove("drag-over"),
		);
		dropZone.addEventListener("drop", (e) => {
			e.preventDefault();
			dropZone.classList.remove("drag-over");
			const file = e.dataTransfer.files[0];
			if (file) handleCsvFile(file);
		});
		fileInput.addEventListener("change", () => {
			if (fileInput.files[0]) handleCsvFile(fileInput.files[0]);
			fileInput.value = "";
		});

		document.getElementById("includeSoldChk").addEventListener("change", renderImportPreview);
		document.getElementById("addAsNewRowChk").addEventListener("change", renderImportPreview);

		document.getElementById("importBtn").addEventListener("click", () => {
			if (!lastParsed) return;
			const preview = computeImportPreview(lastParsed);
			const snapshotDate = lastParsed.meta.priceDate || todayLocalISO();
			const snapshotPrices = {};
			lastParsed.rows.forEach((r) => {
				snapshotPrices[r.id] = r.price;
			});
			const keepQty = new Set(
				preview.conflicts.map((x) => x.row.id).filter((id) => !importUseCsvQty.has(id)),
			);
			mutate((s) => {
				// Before syncing, since syncing can change card ids (portfolio moves).
				s.cards = s.cards.filter((c) => !importRemoveMissing.has(c.id));
				preview.toAdd.forEach((r) => s.cards.push({ ...r }));
				// Existing cards re-imported as a new row get a disambiguated id so
				// edit/sell/select (all keyed on card.id) still target the right row.
				const usedIds = new Set(s.cards.map((c) => c.id));
				preview.toAddAsNew.forEach((r) => {
					let id = r.id;
					let n = 2;
					while (usedIds.has(id)) {
						id = `${r.id}#${n}`;
						n++;
					}
					usedIds.add(id);
					s.cards.push({ ...r, id });
				});
				preview.toSyncExisting.forEach((r) => {
					const card =
						s.cards.find((c) => c.id === r.id) ||
						s.cards.find((c) => cardSoftKey(c) === cardSoftKey(r));
					if (!card) return;
					if (!keepQty.has(r.id)) card.qty = r.qty;
					// A blank price in the file parses as 0; keep the old one then.
					if (r.price > 0) card.price = r.price;
					if (hasCost(r)) card.cost = r.cost;
					// Collectr is the source of truth for which portfolio a card is
					// in, same as it is for qty above — sync it even without
					// a checkbox.
					movePortfolio(s, card, r.pf);
				});
				s.meta.lastImport = new Date().toISOString();
				if (lastParsed.meta.priceDate) s.meta.priceDate = lastParsed.meta.priceDate;

				s.priceHistory = s.priceHistory || [];
				const lastSnapshot = s.priceHistory[s.priceHistory.length - 1];
				if (lastSnapshot && lastSnapshot.date === snapshotDate) {
					lastSnapshot.prices = snapshotPrices;
				} else {
					s.priceHistory.push({ date: snapshotDate, prices: snapshotPrices });
					if (s.priceHistory.length > PRICE_HISTORY_LIMIT) s.priceHistory.shift();
				}
			});
			const resultBox = document.getElementById("importResult");
			const added = preview.toAdd.length + preview.toAddAsNew.length;
			resultBox.textContent = `Importert: ${added} nye, ${preview.toSyncExisting.length} oppdatert, ${importRemoveMissing.size} fjernet.`;
			resultBox.className = "import-status ok";
			lastParsed = null;
			renderImportPreview();
		});

		document.getElementById("downloadBackupBtn").addEventListener("click", () => {
			downloadFile(
				`kortbok-${todayLocalISO()}.json`,
				JSON.stringify(state, null, 2),
				"application/json",
			);
			mutate((s) => {
				s.meta.lastBackup = new Date().toISOString();
			});
		});

		document.getElementById("restoreFileInput").addEventListener("change", async (e) => {
			const file = e.target.files[0];
			e.target.value = "";
			if (!file) return;
			let parsed;
			try {
				parsed = JSON.parse(await file.text());
			} catch (err) {
				showImportDataStatus("Filen er ikke gyldig JSON.", "err");
				return;
			}
			if (!isValidState(parsed)) {
				showImportDataStatus("Filen ser ikke ut som en Kortbok-sikkerhetskopi.", "err");
				return;
			}
			const ok = await confirmDialog(
				"Dette overskriver alle data i Kortbok med innholdet i filen. Fortsette?",
			);
			if (!ok) return;
			replaceState(parsed);
			showImportDataStatus("Gjenopprettet fra sikkerhetskopi.", "ok");
		});
		document.getElementById("restoreBackupBtn").addEventListener("click", () => {
			document.getElementById("restoreFileInput").click();
		});

		document.getElementById("costImportBtn").addEventListener("click", () => {
			document.getElementById("costFileInput").click();
		});
		document.getElementById("costFileInput").addEventListener("change", async (e) => {
			const file = e.target.files[0];
			e.target.value = "";
			if (!file) return;
			const text = await file.text();
			let source;
			if (/\.json$/i.test(file.name)) {
				try {
					source = JSON.parse(text);
				} catch (err) {
					showImportDataStatus("Filen er ikke gyldig JSON.", "err");
					return;
				}
				if (!isValidState(source)) {
					showImportDataStatus("Filen ser ikke ut som en Kortbok-sikkerhetskopi.", "err");
					return;
				}
			} else {
				const parsed = window.KB.csv.parseCollectrCSV(text);
				if (parsed.error) {
					showImportDataStatus(parsed.error, "err");
					return;
				}
				source = { cards: parsed.rows };
			}
			const plan = planCostImport(source);
			if (!plan.cards.length && !plan.saleItems.length) {
				showImportDataStatus("Fant ingen nye kostpriser i filen.", "ok");
				return;
			}
			const ok = await confirmDialog(
				`Oppdatere kostpris på ${plan.cards.length} kort i samlingen og ${plan.saleItems.length} solgte kort? Ingenting annet endres.`,
			);
			if (!ok) return;
			mutate((s) => applyCostImport(s, plan));
			showImportDataStatus(
				`Kostpris oppdatert på ${plan.cards.length} kort og ${plan.saleItems.length} solgte kort.`,
				"ok",
			);
		});

		document.getElementById("exportCsvBtn").addEventListener("click", () => {
			const csv = window.KB.csv.toCollectrCSV(state.cards, todayLocalISO());
			downloadFile(`kortbok-samling-${todayLocalISO()}.csv`, csv, "text/csv");
		});

		document.getElementById("deleteAllBtn").addEventListener("click", async () => {
			const ok = await confirmDialog(
				"Slette ALLE data i Kortbok? Dette kan ikke angres (last ned en sikkerhetskopi først om du er usikker).",
			);
			if (!ok) return;
			replaceState(defaultState());
			showImportDataStatus("Alle data er slettet.", "ok");
		});

		initGistSync();
	}

	function showImportDataStatus(msg, type) {
		const el = document.getElementById("dataStatus");
		el.textContent = msg;
		el.className = `import-status ${type || ""}`;
	}

	function downloadFile(filename, content, mime) {
		const blob = new Blob([content], { type: mime });
		const url = URL.createObjectURL(blob);
		const a = document.createElement("a");
		a.href = url;
		a.download = filename;
		document.body.appendChild(a);
		a.click();
		a.remove();
		URL.revokeObjectURL(url);
	}

	function renderBackupReminder() {
		const el = document.getElementById("backupReminder");
		const last = state.meta.lastBackup;
		const stale =
			!last || Date.now() - new Date(last).getTime() > 14 * 24 * 60 * 60 * 1000;
		el.classList.toggle("hidden", !stale);
		if (stale) {
			el.textContent = last
				? `Siste sikkerhetskopi er fra ${fmtDate(last)} — over 14 dager siden.`
				: "Du har ingen sikkerhetskopi ennå.";
		}
	}

	// ---------- GitHub Gist sync ----------

	// Last known remote `updated_at` for the Gist we last synced with, so a
	// push can tell "nothing's changed remotely" apart from "someone else
	// (another device/tab) pushed since our last sync" — scoped to gistId
	// since switching to a different Gist should never compare against a
	// stale timestamp from the previous one.
	function getStoredGistUpdatedAt(gistId) {
		try {
			const raw = JSON.parse(localStorage.getItem(GIST_UPDATED_KEY) || "null");
			return raw && raw.gistId === gistId ? raw.updatedAt : null;
		} catch {
			return null;
		}
	}

	function setStoredGistUpdatedAt(gistId, updatedAt) {
		localStorage.setItem(GIST_UPDATED_KEY, JSON.stringify({ gistId, updatedAt }));
	}

	// "Local changes not yet pushed". Set by mutate() and replaceState(),
	// cleared ("0") by a successful push or pull. A missing key (browser that
	// predates this flag) counts as dirty, so the first auto-pull there asks
	// instead of silently overwriting.
	function markGistDirty(dirty) {
		localStorage.setItem(GIST_DIRTY_KEY, dirty ? "1" : "0");
	}
	function isGistDirty() {
		return localStorage.getItem(GIST_DIRTY_KEY) !== "0";
	}

	// Fetches the Gist and its parsed Kortbok state. The Gist API cuts
	// `content` off at ~1 MB and sets `truncated`; the full file then has to
	// come from `raw_url`. Also falls back when `content` doesn't parse, in
	// case the flag is ever missing. Pass `data` to reuse a Gist response
	// already fetched.
	async function fetchGistState(token, gistId, data) {
		if (!data) {
			const res = await fetch(`https://api.github.com/gists/${gistId}`, {
				headers: ghHeaders(token),
				cache: "no-store",
			});
			if (!res.ok) throw new Error(`GitHub API-feil (${res.status})`);
			data = await res.json();
		}
		const file = data.files[GIST_FILENAME];
		if (!file) throw new Error(`Fant ingen ${GIST_FILENAME} i denne Gisten.`);
		let parsed = null;
		if (!file.truncated) {
			try {
				parsed = JSON.parse(file.content);
			} catch (_) {}
		}
		if (!parsed) {
			const rawRes = await fetch(file.raw_url, { cache: "no-store" });
			if (!rawRes.ok) throw new Error(`Kunne ikke hente hele filen (${rawRes.status})`);
			parsed = JSON.parse(await rawRes.text());
		}
		if (!isValidState(parsed)) throw new Error("Innholdet er ikke gyldig Kortbok-data.");
		return { data, parsed };
	}

	function applyPulledState(gistId, data, parsed) {
		setStoredGistUpdatedAt(gistId, data.updated_at);
		replaceState(parsed);
		markGistDirty(false);
	}

	// Runs on page load and when the tab becomes visible again. Only pulls
	// when the Gist's `updated_at` differs from what we last synced; with no
	// unpushed local changes it just applies it, otherwise it asks first.
	// Skipped while a dialog is open so it never yanks state mid-edit.
	async function autoPullFromGist() {
		const token = localStorage.getItem(TOKEN_KEY);
		const gistId = localStorage.getItem(GIST_ID_KEY);
		if (!token || !gistId) return;
		if (document.querySelector("dialog[open]")) return;
		if (Date.now() - lastAutoPullAt < AUTO_PULL_MIN_INTERVAL_MS) return;
		lastAutoPullAt = Date.now();
		try {
			const metaRes = await fetch(`https://api.github.com/gists/${gistId}`, {
				headers: ghHeaders(token),
				cache: "no-store",
			});
			if (!metaRes.ok) throw new Error(`GitHub API-feil (${metaRes.status})`);
			const meta = await metaRes.json();
			if (meta.updated_at === getStoredGistUpdatedAt(gistId)) return;

			const { data, parsed } = await fetchGistState(token, gistId, meta);
			if (isGistDirty()) {
				const ok = await confirmDialog(
					"Gisten har nyere data (fra en annen enhet), men du har også endringer her som ikke er lastet opp. Hente fra Gist? Endringene i denne nettleseren går da tapt.",
				);
				if (!ok) {
					setSyncStatus(
						"Gisten har nyere data som ikke er hentet. Last opp for å overskrive den, eller hent for å bruke den.",
						"err",
					);
					return;
				}
			}
			applyPulledState(gistId, data, parsed);
			setSyncStatus("Hentet nyere data fra Gist automatisk.", "ok");
			showToast("Hentet nyere data fra Gist.");
		} catch (err) {
			console.error(err);
			setSyncStatus(`Automatisk henting feilet: ${err.message}`, "err");
		}
	}

	function ghHeaders(token) {
		return {
			Authorization: `token ${token}`,
			Accept: "application/vnd.github+json",
			"Content-Type": "application/json",
		};
	}

	function setSyncStatus(msg, type) {
		const el = document.getElementById("syncStatus");
		el.textContent = msg;
		el.className = `import-status ${type || ""}`;
	}

	// Shared by the manual "Last opp til Gist" button and autosave. Creates a
	// new Gist when gistId is empty (manual push only — autosave never does
	// this, see scheduleAutoGistPush), otherwise PATCHes the existing one.
	//
	// Before PATCHing, compares the Gist's current `updated_at` against the
	// value stored from our own last successful push/pull. A mismatch means
	// another device/tab pushed since we last synced, so blindly PATCHing
	// would silently discard that write (last-write-wins). Autosave just
	// skips the push and reports it; a manual push asks for confirmation.
	async function pushToGist(token, gistId, { silent } = {}) {
		const body = {
			description: "Kortbok data",
			files: {
				[GIST_FILENAME]: { content: JSON.stringify(state) },
			},
		};
		setSyncStatus(silent ? "Autolagrer…" : "Sender…", "");
		try {
			let res;
			const empty = !state.cards.length && !state.sales.length && !state.purchases.length;
			if (gistId && empty) {
				if (silent) return null;
				if (!(await confirmDialog("Det er ingen data i denne nettleseren. Overskrive Gisten med tomme data?"))) {
					setSyncStatus("Avbrutt.", "");
					return null;
				}
			}
			if (gistId) {
				const known = getStoredGistUpdatedAt(gistId);
				if (known) {
					const checkRes = await fetch(`https://api.github.com/gists/${gistId}`, {
						headers: ghHeaders(token),
						cache: "no-store",
					});
					if (checkRes.ok) {
						const remote = await checkRes.json();
						if (remote.updated_at && remote.updated_at !== known) {
							if (silent) {
								setSyncStatus(
									"Autolagring hoppet over: Gisten er endret et annet sted siden sist. Synkroniser manuelt.",
									"err",
								);
								return null;
							}
							const overwrite = await confirmDialog(
								"Gisten har blitt endret et annet sted (annen enhet/fane) siden du sist synkroniserte herfra. Overskrive den med dataene i denne nettleseren?",
							);
							if (!overwrite) {
								setSyncStatus("Avbrutt.", "");
								return null;
							}
						}
					}
				}
				res = await fetch(`https://api.github.com/gists/${gistId}`, {
					method: "PATCH",
					headers: ghHeaders(token),
					body: JSON.stringify(body),
				});
			} else {
				body.public = false;
				res = await fetch("https://api.github.com/gists", {
					method: "POST",
					headers: ghHeaders(token),
					body: JSON.stringify(body),
				});
			}
			if (!res.ok) throw new Error(`GitHub API-feil (${res.status})`);
			const data = await res.json();
			document.getElementById("gistIdInput").value = data.id;
			localStorage.setItem(TOKEN_KEY, token);
			localStorage.setItem(GIST_ID_KEY, data.id);
			setStoredGistUpdatedAt(data.id, data.updated_at);
			markGistDirty(false);
			setSyncStatus(
				silent ? `Autolagret til Gist ${data.id}.` : `Lastet opp til Gist ${data.id}.`,
				"ok",
			);
			return data.id;
		} catch (err) {
			console.error(err);
			setSyncStatus(
				`${silent ? "Autolagring" : "Opplasting"} feilet: ${err.message}`,
				"err",
			);
			throw err;
		}
	}

	// Debounced so a burst of edits (typing, dragging a slider) doesn't fire
	// one PATCH per keystroke — only once AUTO_GIST_DELAY_MS after the last
	// mutate(). Silently does nothing until the user has both opted in via
	// the checkbox AND already has a Gist (a token alone isn't enough —
	// autosave never creates a new Gist on its own, only a manual push does).
	function scheduleAutoGistPush() {
		if (localStorage.getItem(AUTO_SYNC_KEY) !== "1") return;
		const token = localStorage.getItem(TOKEN_KEY);
		const gistId = localStorage.getItem(GIST_ID_KEY);
		if (!token || !gistId) return;
		clearTimeout(autoGistTimer);
		autoGistTimer = setTimeout(() => {
			pushToGist(token, gistId, { silent: true }).catch(() => {});
		}, AUTO_GIST_DELAY_MS);
	}

	function initGistSync() {
		const tokenInput = document.getElementById("tokenInput");
		const gistIdInput = document.getElementById("gistIdInput");
		const autoSyncChk = document.getElementById("autoSyncChk");
		tokenInput.value = localStorage.getItem(TOKEN_KEY) || "";
		gistIdInput.value = localStorage.getItem(GIST_ID_KEY) || "";
		autoSyncChk.checked = localStorage.getItem(AUTO_SYNC_KEY) === "1";

		document.getElementById("saveTokenBtn").addEventListener("click", () => {
			localStorage.setItem(TOKEN_KEY, tokenInput.value.trim());
			localStorage.setItem(GIST_ID_KEY, gistIdInput.value.trim());
			setSyncStatus("Innstillinger lagret i denne nettleseren.", "ok");
			lastAutoPullAt = 0;
			autoPullFromGist();
		});

		document.getElementById("forgetTokenBtn").addEventListener("click", () => {
			localStorage.removeItem(TOKEN_KEY);
			localStorage.removeItem(GIST_ID_KEY);
			localStorage.removeItem(AUTO_SYNC_KEY);
			localStorage.removeItem(GIST_UPDATED_KEY);
			tokenInput.value = "";
			gistIdInput.value = "";
			autoSyncChk.checked = false;
			setSyncStatus("Token og Gist-ID glemt.", "");
		});

		autoSyncChk.addEventListener("change", () => {
			localStorage.setItem(AUTO_SYNC_KEY, autoSyncChk.checked ? "1" : "0");
			if (autoSyncChk.checked && !gistIdInput.value.trim()) {
				setSyncStatus(
					"Autolagring er på, men du må laste opp til Gist én gang manuelt først.",
					"err",
				);
			}
		});

		document.getElementById("pushGistBtn").addEventListener("click", async () => {
			const token = tokenInput.value.trim();
			if (!token) {
				setSyncStatus("Lim inn en GitHub-token først.", "err");
				return;
			}
			try {
				await pushToGist(token, gistIdInput.value.trim());
			} catch {
				// pushToGist already reported the error via setSyncStatus.
			}
		});

		document.getElementById("pullGistBtn").addEventListener("click", async () => {
			const token = tokenInput.value.trim();
			const gistId = gistIdInput.value.trim();
			if (!token || !gistId) {
				setSyncStatus("Fyll inn både token og Gist-ID.", "err");
				return;
			}
			setSyncStatus("Henter…", "");
			try {
				const { data, parsed } = await fetchGistState(token, gistId);
				const ok = await confirmDialog(
					"Dette overskriver dataene dine i denne nettleseren med innholdet fra Gisten. Fortsette?",
				);
				if (!ok) {
					setSyncStatus("Avbrutt.", "");
					return;
				}
				localStorage.setItem(TOKEN_KEY, token);
				localStorage.setItem(GIST_ID_KEY, gistId);
				applyPulledState(gistId, data, parsed);
				setSyncStatus("Hentet fra Gist.", "ok");
			} catch (err) {
				console.error(err);
				setSyncStatus(`Henting feilet: ${err.message}`, "err");
			}
		});
	}

	// ---------- other devices ----------

	function setDeviceStatus(msg, type) {
		const el = document.getElementById("deviceStatus");
		el.textContent = msg;
		el.className = `import-status ${type || ""}`;
	}

	async function copyText(text, done) {
		try {
			await navigator.clipboard.writeText(text);
			setDeviceStatus(done, "ok");
		} catch {
			window.prompt("Kopier teksten:", text);
		}
	}

	function initDeviceSync() {
		const gistId = () => document.getElementById("gistIdInput").value.trim();
		const needId = () => setDeviceStatus("Last opp til Gist først, så får du en Gist-ID.", "err");
		document.getElementById("copyGistIdBtn").addEventListener("click", () => {
			if (!gistId()) return needId();
			copyText(gistId(), "Gist-ID kopiert.");
		});
		document.getElementById("copyLinkBtn").addEventListener("click", () => {
			if (!gistId()) return needId();
			copyText(`${location.origin}${location.pathname}#gist=${gistId()}`, "Oppsettslenke kopiert.");
		});
		document.getElementById("copyTokenLinkBtn").addEventListener("click", () => {
			const token = document.getElementById("tokenInput").value.trim();
			if (!gistId()) return needId();
			if (!token) return setDeviceStatus("Lim inn en GitHub-token først.", "err");
			copyText(
				`${location.origin}${location.pathname}#gist=${gistId()}&token=${token}`,
				"Lenke med token kopiert. Ikke del den med andre.",
			);
		});
		document.getElementById("copyDataBtn").addEventListener("click", () =>
			copyText(JSON.stringify(state), "Alle data kopiert."),
		);
		document.getElementById("pasteDataBtn").addEventListener("click", async () => {
			const input = document.getElementById("pasteDataInput");
			let obj;
			try {
				obj = JSON.parse(input.value);
			} catch {
				obj = null;
			}
			if (!isValidState(obj)) return setDeviceStatus("Dette ser ikke ut som kopierte data.", "err");
			if (!(await confirmDialog("Dette overskriver dataene i denne nettleseren. Fortsette?"))) return;
			obj.meta = obj.meta || {};
			replaceState(obj);
			input.value = "";
			setDeviceStatus("Data importert.", "ok");
		});
	}

	// Opened via a setup link (#gist=<id>): remember the id after a confirm.
	// Autosave is switched off so nothing is written before the user chooses it.
	async function applySetupLink() {
		const m = location.hash.match(/^#gist=([a-f0-9]+)(?:&token=(\w+))?$/i);
		if (!m) return;
		history.replaceState(null, "", location.pathname + location.search);
		const ok = await confirmDialog(
			`Koble denne nettleseren til Gist ${m[1]}? Gjør dette bare hvis du laget lenken selv.`,
		);
		if (!ok) return;
		localStorage.setItem(GIST_ID_KEY, m[1]);
		if (m[2]) {
			localStorage.setItem(TOKEN_KEY, m[2]);
			document.getElementById("tokenInput").value = m[2];
		}
		localStorage.setItem(AUTO_SYNC_KEY, "0");
		localStorage.removeItem(GIST_UPDATED_KEY);
		const empty = !state.cards.length && !state.sales.length && !state.purchases.length;
		markGistDirty(!empty);
		document.getElementById("gistIdInput").value = m[1];
		document.getElementById("autoSyncChk").checked = false;
		switchTab("import");
		if (localStorage.getItem(TOKEN_KEY)) {
			lastAutoPullAt = 0;
			autoPullFromGist();
		} else {
			setSyncStatus("Lim inn GitHub-tokenet ditt og trykk «Lagre innstillinger».", "");
			document.getElementById("tokenInput").focus();
		}
	}

	// ---------- confirm dialog ----------

	function confirmDialog(message) {
		return new Promise((resolve) => {
			const dialog = document.getElementById("confirmDialog");
			document.getElementById("confirmMessage").textContent = message;
			const okBtn = document.getElementById("confirmOkBtn");
			const cancelBtn = document.getElementById("confirmCancelBtn");
			function cleanup(result) {
				okBtn.removeEventListener("click", onOk);
				cancelBtn.removeEventListener("click", onCancel);
				dialog.removeEventListener("cancel", onCancel);
				dialog.close();
				resolve(result);
			}
			function onOk() {
				cleanup(true);
			}
			function onCancel() {
				cleanup(false);
			}
			okBtn.addEventListener("click", onOk);
			cancelBtn.addEventListener("click", onCancel);
			dialog.addEventListener("cancel", onCancel);
			dialog.showModal();
		});
	}

	// ---------- init ----------

	function renderAll() {
		renderOversikt();
		renderSamling();
		renderSalg();
		renderKjop();
		renderBackupReminder();
		if (storageOk) clearWarning();
	}

	document.getElementById("goImportBtn")?.addEventListener("click", () =>
		switchTab("import"),
	);

	initTabs();
	initProfitChartHover();
	initProfitModeButtons();
	initOversiktControls();
	initMoverButtons();
	initGoals();
	initCardImages();
	initSamlingEvents();
	initCardDialog();
	initFindCardDialog();
	initNewSaleDialog();
	initSalgEvents();
	initKjopEvents();
	initImportEvents();
	initPeriodButtons();
	initDeviceSync();
	renderAll();
	if (location.hash.startsWith("#gist=")) applySetupLink();
	else autoPullFromGist();
	window.addEventListener("hashchange", applySetupLink);
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "visible") autoPullFromGist();
	});

	window.KB.app = { mutate, replaceState, uid };
})();

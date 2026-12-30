// Piplup-sjekkliste, budsjett, flip-kalkulator og CSV-eksport av salg/kjøp.
// Leser bare state; egne innstillinger ligger i egne localStorage-nøkler, så
// kortbok.v1 er uendret.
(function () {
	const BUDGET_KEY = "kortbok-sparebudsjett";
	const BUDGET_DEFAULT = { amount: 500, start: "2026-12" };
	const PRICE_DATE = "30.12.2026";
	const N = "Normal", R = "Reverse Holofoil", H = "Holofoil";

	// Engelske Piplup-kort slik Collectr navngir dem: [navn, sett, nummer, {variant: pris}, gruppe]
	const WC = "wc";
	const MISC = "Miscellaneous Cards & Products";
	const CE = "Cosmic Eclipse";
	const WCD = "World Championship Decks";
	const LIST = [
		["Piplup", "Diamond and Pearl", "93", { [N]: 20.4, [R]: 53.5 }],
		["Piplup", "Diamond and Pearl Promos", "DP03", { [H]: 631.51 }],
		["Piplup (71)", "Majestic Dawn", "71", { [N]: 4.81, [R]: 87.57 }],
		["Piplup (72)", "Majestic Dawn", "72", { [N]: 18.16, [R]: 115.77 }],
		["Piplup", "Countdown Calendar Promos", "72", { [N]: 2352.73 }],
		["Piplup", "DP Training Kit 1 Blue", "5", { [N]: 19.91 }],
		["Piplup", "DP Trainer Kit: Manaphy & Lucario", "5", { [N]: 14.31 }],
		["Piplup", "POP Series 6", "15", { [N]: 159.66, [H]: 159.66 }],
		["Piplup", "POP Series 8", "15", { [N]: 34.92 }],
		["Piplup", "POP Series 9", "16", { [N]: 85.54 }],
		["Piplup (Platinum)", "Burger King Promos", "71", { [R]: 326.71 }],
		["Piplup (Diamond and Pearl)", "Burger King Promos", "93", { [R]: 360.13 }],
		["Piplup", "Platinum", "85", { [N]: 12.71, [R]: 103.59 }],
		["Piplup", "Supreme Victors", "121", { [N]: 13.03, [R]: 92.81 }],
		["Piplup", "Dark Explorers", "27", { [N]: 13.67, [R]: 33.32 }],
		["Piplup", "Legendary Treasures", "33", { [N]: 29.15, [R]: 174.72 }],
		["Piplup", "Legendary Treasures: Radiant Collections", "RC6", { [H]: 153.47 }],
		["Piplup", "BREAKthrough", "36", { [N]: 8.01, [R]: 44.21 }],
		["Piplup", "XY Trainer Kit: Pikachu Libre & Suicune", "16", { [N]: 27.22 }],
		["Piplup", "SM Trainer Kit: Alolan Sandslash & Alolan Ninetales", "11", { [N]: 79.35 }],
		["Piplup (31)", "Ultra Prism", "31/156", { [N]: 1.6, [R]: 20.4 }],
		["Piplup (32)", "Ultra Prism", "32/156", { [N]: 4.06, [R]: 99.64 }],
		["Piplup (Toys R Us)", MISC, "032/156", { [H]: 545.65 }],
		["Piplup (Build-A-Bear Workshop Exclusive)", MISC, "032/156", { [N]: 845.95 }],
		["Piplup (Cosmos Holo)", MISC, "093/130", { [H]: 614.1 }],
		["Piplup", "First Partner Pack", "093/130", { [N]: 28.62 }],
		["Blastoise & Piplup GX", CE, "38/236", { [H]: 792.64 }],
		["Piplup", CE, "54/236", { [N]: 2.67, [R]: 13.78 }],
		["Blastoise & Piplup GX (Full Art)", CE, "214/236", { [H]: 614.29 }],
		["Blastoise & Piplup GX (Alternate Full Art)", CE, "215/236", { [H]: 5500.64 }],
		["Piplup (Secret)", CE, "239/236", { [H]: 456.87 }],
		["Blastoise & Piplup GX (Secret)", CE, "253/236", { [H]: 936.39 }],
		["Piplup", "McDonald's 25th Anniversary Promos", "20/25", { [N]: 10.01, [H]: 69.34 }],
		["Piplup", "Brilliant Stars", "035/172", { [N]: 0.43, [R]: 2.14 }],
		["Piplup", "Phantasmal Flames", "027/094", { [N]: 1.9, [R]: 2.5 }],
		["Piplup", "Phantasmal Flames", "098/094", { [H]: 107.77 }],
		["Piplup", "Mega Evolution Promos", "042", { [H]: 108.17 }],
		["Piplup (15)(Dylan Lefavour)", WCD, "15/17", { [N]: 162.61 }, WC],
		["Piplup (DP03)(Dylan Lefavour)", WCD, "DP03", { [N]: 170.11 }, WC],
		["Piplup (72)(Dylan Lefavour)", WCD, "72/100", { [N]: 210.34 }, WC],
		["Piplup (Akira Miyazaki)", WCD, "93/130", { [N]: 114.47 }, WC],
	];

	const rows = LIST.flatMap(([name, set, no, variants, group]) =>
		Object.entries(variants).map(([variant, price]) => ({ name, set, no, variant, price, group })),
	);

	const lower = (s) => String(s || "").trim().toLowerCase();
	const num = (s) => lower(s).split("/")[0].replace(/^0+/, "");
	const slot = (c) => `${lower(c.set)}|${num(c.no)}|${lower(c.variant)}`;
	const exact = (c) => `${lower(c.name)}|${slot(c)}`;

	// Eksakt navn først. Ellers sett+nummer+variant, men bare når det peker på ett kort.
	function matchOwned(cards) {
		const byExact = new Map(rows.map((r) => [exact(r), r]));
		const bySlot = new Map();
		rows.forEach((r) => bySlot.set(slot(r), bySlot.has(slot(r)) ? null : r));
		const owned = new Set(), unknown = [];
		cards.forEach((c) => {
			if (!/piplup/i.test(c.name) || !(c.qty > 0)) return;
			if (/japan/i.test(c.pf) || /\((jp|cn)[^)]*\)/i.test(c.name)) return;
			const hit = byExact.get(exact(c)) || bySlot.get(slot(c));
			if (hit) owned.add(hit);
			else unknown.push(c);
		});
		return { owned, unknown };
	}

	// Potten fylles med `amount` hver måned fra `start` (YYYY-MM); ubrukt spares opp.
	function budgetStatus(purchases, sales, { amount, start }, month) {
		const sum = (list, key) => list.reduce((n, x) => n + (Number(x[key]) || 0), 0);
		const index = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
		const months = Math.max(0, index(month) - index(start) + 1);
		const inPeriod = purchases.filter((p) => String(p.date).slice(0, 7) >= start && String(p.date).slice(0, 7) <= month);
		const saved = months * amount;
		const spent = sum(inPeriod, "amount");
		const sold = sales.filter((s) => s.status !== "draft");
		return { months, saved, spent, left: saved - spent, bought: sum(purchases, "amount"), sold: sum(sold, "price") };
	}

	// Kjøper betaler frakten ved videresalg; fraktIn er det du selv betaler.
	function flip({ ad, shipping, market, margin }) {
		const cost = ad + shipping;
		const profit = market - cost;
		const maxBid = market * (1 - margin / 100) - shipping;
		return { cost, profit, pct: market > 0 ? (profit / market) * 100 : 0, maxBid: Math.max(0, Math.floor(maxBid)) };
	}

	// Semikolon og desimalkomma, så norsk Excel åpner filen riktig.
	function toCSV(header, data) {
		const field = (v) => {
			if (typeof v === "number") return String(Math.round(v * 100) / 100).replace(".", ",");
			let s = v == null ? "" : String(v);
			if (/^[=+\-@]/.test(s)) s = "'" + s;
			return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
		};
		return "\ufeff" + [header, ...data].map((r) => r.map(field).join(";")).join("\r\n");
	}

	function salesCSV(sales) {
		return toCSV(
			["Dato", "Tittel", "Plattform", "Status", "Salgssum", "Frakt", "Antall kort", "Kort", "Kjent kostpris", "Notat"],
			sales.map((s) => {
				const items = s.items || [];
				const known = items.filter((i) => typeof i.cost === "number");
				return [
					s.date, s.title, s.platform, s.status === "draft" ? "Kladd" : "Solgt",
					Number(s.price) || 0, Number(s.shipping) || 0,
					items.reduce((n, i) => n + (i.qty || 0), 0),
					items.map((i) => `${i.qty}x ${i.name} ${i.no || ""} ${i.variant || ""}`.trim()).join(", "),
					known.length ? known.reduce((n, i) => n + i.cost * i.qty, 0) : "",
					s.note,
				];
			}),
		);
	}

	const purchasesCSV = (list) =>
		toCSV(["Dato", "Beløp", "Notat"], list.map((p) => [p.date, Number(p.amount) || 0, p.note]));

	window.KB = window.KB || {};
	window.KB.features = { rows, matchOwned, budgetStatus, flip, salesCSV, purchasesCSV };
	if (typeof document === "undefined") return;

	// ---------- visning ----------
	const $ = (id) => document.getElementById(id);
	const kr = (n) => `${Math.round(n).toLocaleString("nb-NO")} kr`;
	const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
	let state = null, showAll = false, showWC = false;

	function budgetSettings() {
		try {
			const v = JSON.parse(localStorage.getItem(BUDGET_KEY));
			if (v && v.amount > 0 && /^\d{4}-(0[1-9]|1[0-2])$/.test(v.start)) return v;
		} catch {}
		return BUDGET_DEFAULT;
	}

	function renderPiplup() {
		const { owned, unknown } = matchOwned(state.cards);
		const list = rows.filter((r) => showWC || r.group !== WC);
		const have = list.filter((r) => owned.has(r)).length;
		const missing = list.length - have;
		const cost = list.filter((r) => !owned.has(r)).reduce((n, r) => n + r.price, 0);
		const visible = list.filter((r) => showAll || !owned.has(r)).sort((a, b) => a.price - b.price);
		$("pipPanel").innerHTML = `
			<div class="goal-head"><span>Har ${have} av ${list.length} varianter</span><strong>${missing} mangler · ca. ${kr(cost)}</strong></div>
			<div class="goal-bar"><i style="width:${Math.round((have / list.length) * 100)}%"></i></div>
			<p class="feature-controls">
				<label><input type="checkbox" id="pipAllChk" ${showAll ? "checked" : ""} /> Vis også dem jeg har</label>
				<label><input type="checkbox" id="pipWcChk" ${showWC ? "checked" : ""} /> Ta med VM-kort</label>
			</p>
			<div class="table-scroll pip-scroll"><table class="fit-table"><thead><tr><th>Kort</th><th>Pris</th><th></th></tr></thead><tbody>
			${visible.map((r) => `<tr><td>${owned.has(r) ? "✓ " : ""}${esc(r.set)} ${esc(r.no)}<br /><span class="muted">${esc(r.name)} · ${esc(r.variant)}</span></td><td class="num">${kr(r.price)}</td><td><a href="https://www.finn.no/recommerce/forsale/search?q=${encodeURIComponent(`piplup ${r.set.replace(MISC, "")}`.trim())}" target="_blank" rel="noopener">Finn</a></td></tr>`).join("")}
			</tbody></table></div>
			<p class="muted">Priser fra Collectr ${PRICE_DATE}, oppdateres ikke automatisk.${unknown.length ? ` Ikke gjenkjent i lista: ${unknown.map((c) => esc(`${c.name} (${c.set} ${c.no})`)).join(", ")}.` : ""}</p>`;
		$("pipAllChk").onchange = (e) => { showAll = e.target.checked; renderPiplup(); };
		$("pipWcChk").onchange = (e) => { showWC = e.target.checked; renderPiplup(); };
	}

	function renderBudget() {
		const set = budgetSettings();
		const month = new Date().toLocaleDateString("sv-SE").slice(0, 7);
		const b = budgetStatus(state.purchases, state.sales, set, month);
		const net = b.sold - b.bought;
		const used = b.saved > 0 ? Math.min(100, (b.spent / b.saved) * 100) : 0;
		$("budgetPanel").innerHTML = `
			<div class="goal-head"><span>Spart opp</span><strong class="${b.left < 0 ? "loss" : ""}">${b.left < 0 ? `${kr(-b.left)} over` : `${kr(b.left)} å bruke`}</strong></div>
			<div class="goal-bar"><i style="width:${used}%${b.left < 0 ? ";background:var(--loss)" : ""}"></i></div>
			<div class="goal-foot"><span>Brukt ${kr(b.spent)} av ${kr(b.saved)} · ${kr(set.amount)}/mnd fra ${set.start}</span><button type="button" class="btn-sm" id="budgetEdit">Endre</button></div>
			<p>Totalt: kjøpt ${kr(b.bought)}, solgt ${kr(b.sold)} · <span class="${net < 0 ? "loss" : "gain"}">${net < 0 ? `${kr(-net)} igjen til du går i null` : `${kr(net)} i pluss`}</span></p>`;
		$("budgetEdit").onclick = () => {
			const amount = Number(prompt("Beløp per måned (kr)", set.amount));
			if (!(amount > 0)) return;
			const start = prompt("Spare fra måned (ÅÅÅÅ-MM)", set.start);
			if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(start)) return;
			localStorage.setItem(BUDGET_KEY, JSON.stringify({ amount, start }));
			renderBudget();
		};
	}

	function renderFlip() {
		const val = (id) => Number($(id).value.replace(",", ".")) || 0;
		const market = val("flipMarket");
		const out = $("flipResult");
		if (!market) return (out.textContent = "Fyll inn markedspris.");
		const margin = $("flipMargin").value === "" ? 30 : val("flipMargin");
		const r = flip({ ad: val("flipAd"), shipping: val("flipShip"), market, margin });
		out.innerHTML = `Du betaler ${kr(r.cost)} · <span class="${r.profit < 0 ? "loss" : "gain"}">${kr(r.profit)} (${Math.round(r.pct)} %)</span> · by høyst <strong>${kr(r.maxBid)}</strong>`;
	}

	window.KB.features.render = (s) => {
		state = s;
		renderPiplup();
		renderBudget();
	};

	["flipAd", "flipShip", "flipMarket", "flipMargin"].forEach((id) => $(id).addEventListener("input", renderFlip));
	renderFlip();

	function download(name, content) {
		const a = document.createElement("a");
		a.href = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
		a.download = `${name}-${new Date().toLocaleDateString("sv-SE")}.csv`;
		a.click();
		URL.revokeObjectURL(a.href);
	}
	$("exportSalesBtn").onclick = () => download("pokeregnskap-salg", salesCSV(state.sales));
	$("exportPurchasesBtn").onclick = () => download("pokeregnskap-kjop", purchasesCSV(state.purchases));
})();

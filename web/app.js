/* 柚子 市場単価ダッシュボード */
(function () {
  "use strict";
  const D = window.YUZU_DATA || {};
  document.getElementById("updated").textContent =
    D.updated ? "(データ更新: " + D.updated + ")" : "";

  const css = (name) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  const CITIES = [
    { key: "tokyo", label: "東京", varName: "--s-tokyo" },
    { key: "osaka", label: "大阪", varName: "--s-osaka" },
    { key: "kyoto", label: "京都", varName: "--s-kyoto" },
  ];
  const OSAKA_MKTS = [
    { key: "honjo", label: "本場", varName: "--s-honjo" },
    { key: "tobu", label: "東部", varName: "--s-tobu" },
  ];

  /* ---------- タブ ---------- */
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
    });
  });

  const fmt = (n) => (n == null ? "-" : Math.round(n).toLocaleString("ja-JP"));

  /* ---------- 汎用折れ線チャート (SVG) ---------- */
  function lineChart(el, series, xLabels, opts) {
    opts = opts || {};
    const W = 900, H = 320, padL = 56, padR = 16, padT = 14, padB = 34;
    const iw = W - padL - padR, ih = H - padT - padB;
    const all = series.flatMap((s) => s.values.filter((v) => v != null));
    if (!all.length) { el.textContent = "データがありません(まだ蓄積中です)"; return; }
    const ymax = Math.max(...all) * 1.08;
    const ymin = 0;
    const n = xLabels.length;
    const X = (i) => padL + (n <= 1 ? iw / 2 : (i * iw) / (n - 1));
    const Y = (v) => padT + ih - ((v - ymin) / (ymax - ymin)) * ih;

    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    // 横グリッド+目盛り
    const ticks = 4;
    for (let t = 0; t <= ticks; t++) {
      const v = ymin + ((ymax - ymin) * t) / ticks;
      const y = Y(v);
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", padL); line.setAttribute("x2", W - padR);
      line.setAttribute("y1", y); line.setAttribute("y2", y);
      line.setAttribute("stroke", t === 0 ? css("--axis") : css("--grid"));
      line.setAttribute("stroke-width", "1");
      svg.appendChild(line);
      const txt = document.createElementNS(ns, "text");
      txt.setAttribute("x", padL - 8); txt.setAttribute("y", y + 4);
      txt.setAttribute("text-anchor", "end");
      txt.setAttribute("font-size", "11"); txt.setAttribute("fill", css("--muted"));
      txt.textContent = fmt(v);
      svg.appendChild(txt);
    }
    // X軸ラベル(間引き)
    const step = Math.max(1, Math.ceil(n / 12));
    for (let i = 0; i < n; i += step) {
      const txt = document.createElementNS(ns, "text");
      txt.setAttribute("x", X(i)); txt.setAttribute("y", H - 10);
      txt.setAttribute("text-anchor", "middle");
      txt.setAttribute("font-size", "11"); txt.setAttribute("fill", css("--muted"));
      txt.textContent = xLabels[i];
      svg.appendChild(txt);
    }
    // 折れ線
    series.forEach((s) => {
      const color = css(s.varName);
      let d = "", pen = false;
      s.values.forEach((v, i) => {
        if (v == null) { pen = false; return; }
        d += (pen ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1) + " ";
        pen = true;
      });
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d.trim());
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", color);
      path.setAttribute("stroke-width", "2");
      path.setAttribute("stroke-linejoin", "round");
      svg.appendChild(path);
      // 点(データが飛び飛びでも見えるように)
      s.values.forEach((v, i) => {
        if (v == null) return;
        const c = document.createElementNS(ns, "circle");
        c.setAttribute("cx", X(i)); c.setAttribute("cy", Y(v));
        c.setAttribute("r", n > 120 ? "1.5" : "3");
        c.setAttribute("fill", color);
        c.setAttribute("stroke", css("--surface"));
        c.setAttribute("stroke-width", n > 120 ? "0.5" : "1.5");
        svg.appendChild(c);
      });
    });

    // ホバー: 縦線+ツールチップ
    const cross = document.createElementNS(ns, "line");
    cross.setAttribute("y1", padT); cross.setAttribute("y2", padT + ih);
    cross.setAttribute("stroke", css("--axis"));
    cross.setAttribute("stroke-width", "1");
    cross.setAttribute("visibility", "hidden");
    svg.appendChild(cross);

    const tip = document.createElement("div");
    tip.className = "tooltip";
    el.appendChild(svg);
    el.appendChild(tip);

    svg.addEventListener("mousemove", (ev) => {
      const rect = svg.getBoundingClientRect();
      const sx = ((ev.clientX - rect.left) / rect.width) * W;
      let idx = Math.round(((sx - padL) / iw) * (n - 1));
      idx = Math.max(0, Math.min(n - 1, idx));
      cross.setAttribute("x1", X(idx)); cross.setAttribute("x2", X(idx));
      cross.setAttribute("visibility", "visible");
      let html = `<div class="tt-title">${opts.tipTitle ? opts.tipTitle(idx) : xLabels[idx]}</div>`;
      series.forEach((s) => {
        const v = s.values[idx];
        if (v == null) return;
        html += `<div class="tt-row"><span class="swatch" style="background:${css(s.varName)}"></span>${s.label}: <b>${fmt(v)}</b>${opts.unit || ""}</div>`;
      });
      tip.innerHTML = html;
      tip.style.display = "block";
      const px = (X(idx) / W) * rect.width;
      tip.style.left = Math.min(px + 12, rect.width - tip.offsetWidth - 4) + "px";
      tip.style.top = "10px";
    });
    svg.addEventListener("mouseleave", () => {
      tip.style.display = "none";
      cross.setAttribute("visibility", "hidden");
    });
  }

  function renderLegend(el, series) {
    el.innerHTML = series
      .map((s) => `<span class="key"><span class="swatch" style="background:${css(s.varName)}"></span>${s.label}</span>`)
      .join("");
  }

  /* ---------- いまの相場サマリー ---------- */
  (function summary() {
    const el = document.getElementById("summary");
    if (!el) return;
    const tiles = [];
    const tile = (label, value, unit, sub) =>
      `<div class="tile"><div class="t-label">${label}</div>` +
      `<div class="t-value">${value}<span class="t-unit"> ${unit}</span></div>` +
      `<div class="t-sub">${sub}</div></div>`;

    // 大阪・本場の直近実勢(数量重みづけ平均)
    const daily = D.osaka_daily || {};
    const dDates = Object.keys(daily).sort();
    for (let i = dDates.length - 1; i >= 0; i--) {
      const m = daily[dDates[i]].honjo;
      if (!m) continue;
      let q = 0, a = 0;
      m.origins.forEach((o) => { if (o.qty && o.avg_per_kg) { q += o.qty; a += o.qty * o.avg_per_kg; } });
      if (q) {
        tiles.push(tile("大阪・本場の実勢平均", fmt(a / q), "円/kg",
          dDates[i].slice(5).replace("-", "/") + " / " + fmt(m.total_kg) + "kg"));
        break;
      }
    }
    // 豊洲の建値
    const seika = D.tokyo_seika_daily || {};
    const sDates = Object.keys(seika).filter((d) => (seika[d] || []).length).sort();
    if (sDates.length) {
      const d = sDates[sDates.length - 1];
      const vals = seika[d].map((r) => r.price_per_kg).filter(Boolean);
      if (vals.length) {
        tiles.push(tile("東京・豊洲の建値", fmt(Math.min(...vals)), "円/kg",
          d.slice(5).replace("-", "/") + " / " + seika[d][0].origin + "パック品"));
      }
    }
    // 最新月の月平均(東京)
    const tk = (D.monthly || {}).tokyo || {};
    const tkMs = Object.keys(tk).sort();
    if (tkMs.length) {
      const last = tkMs[tkMs.length - 1];
      const prev = tk[(parseInt(last.slice(0, 4)) - 1) + last.slice(4)];
      const yoy = prev && prev.price
        ? ((tk[last].price - prev.price) / prev.price * 100).toFixed(0) : null;
      tiles.push(tile("東京の月平均(確定値)", fmt(tk[last].price), "円/kg",
        last + (yoy != null ? ` / 前年同月${yoy >= 0 ? "+" : ""}${yoy}%` : "")));
    }
    el.innerHTML = tiles.join("");
  })();

  /* ---------- 日次タブ: 大阪(実勢) ---------- */
  (function dailyOsaka() {
    const daily = D.osaka_daily || {};
    const dates = Object.keys(daily).sort();
    if (!dates.length) return;

    const wavg = (m) => {
      if (!m) return null;
      let q = 0, a = 0;
      m.origins.forEach((o) => {
        if (o.qty != null && o.avg_per_kg != null) { q += o.qty; a += o.qty * o.avg_per_kg; }
      });
      return q ? a / q : null;
    };

    const series = OSAKA_MKTS.map((mk) => ({
      label: mk.label, varName: mk.varName,
      values: dates.map((d) => wavg(daily[d][mk.key])),
    }));
    const labels = dates.map((d) => d.slice(5).replace("-", "/"));
    lineChart(document.getElementById("chart-daily"), series, labels, {
      unit: "円/kg",
      tipTitle: (i) => dates[i],
    });
    renderLegend(document.getElementById("legend-daily"), series);

    // 単位が分からず1kgあたりに直せない産地がある日(線と平均に入れない)
    const noUnit = dates.flatMap((d) => OSAKA_MKTS
      .filter((mk) => daily[d][mk.key] && daily[d][mk.key].origins.some((o) => !o.unit_kg))
      .map((mk) => d + " " + mk.label));
    document.getElementById("note-no-unit").textContent = noUnit.length
      ? "単位が分からず1kgあたりに直せない産地がある日(その産地は線と平均に入れていません): " + noUnit.join("、")
      : "";

    // 直近テーブル(新しい順に15日分)
    const rows = [];
    dates.slice(-15).reverse().forEach((d) => {
      OSAKA_MKTS.forEach((mk) => {
        const m = daily[d][mk.key];
        if (!m) return;
        m.origins.forEach((o, i) => {
          rows.push(
            `<tr><td>${i === 0 ? d + " " + mk.label : ""}</td>` +
            `<td>${o.name}</td><td>${fmt(o.qty)} kg</td>` +
            `<td>${fmt(o.seri_per_kg && o.seri_per_kg.high)}</td><td>${fmt(o.aitai_per_kg && o.aitai_per_kg.high)}</td>` +
            `<td><b>${fmt(o.avg_per_kg)}</b></td>` +
            `<td>${fmt(o.avg)}円/${o.unit_kg ? o.unit_kg + "kg" : "単位不明"}</td></tr>`
          );
        });
      });
    });
    document.getElementById("table-daily").innerHTML =
      `<tr><th>日付・市場</th><th>産地</th><th>数量</th><th>せり高値<br>(円/kg)</th><th>相対高値<br>(円/kg)</th><th>平均<br>(円/kg)</th><th>元の平均<br>(日報のまま)</th></tr>` +
      rows.join("");
  })();

  /* ---------- 日次タブ: 東京3社の相場表(建値) ---------- */
  (function dailyTatene() {
    const seika = D.tokyo_seika_daily || {};
    const ota = D.ota_daily || {};
    const tama = D.tama_daily || {};

    // 豊洲: 複数行があれば price_per_kg の最小値を代表に
    const seikaVal = (d) => {
      const rows = seika[d];
      if (!rows || !rows.length) return null;
      const vals = rows.map((r) => r.price_per_kg).filter((v) => v != null);
      return vals.length ? Math.min(...vals) : null;
    };

    const SOURCES = [
      { label: "豊洲(シティ青果)", varName: "--s-toyosu", data: seika, val: seikaVal },
      { label: "大田(東京青果)", varName: "--s-ota", data: ota, val: (d) => ota[d] && ota[d].high_per_kg },
      { label: "多摩(多摩青果)", varName: "--s-tama", data: tama, val: (d) => tama[d] && tama[d].high_per_kg },
    ];
    const dates = [...new Set(SOURCES.flatMap((s) => Object.keys(s.data)))].sort();
    if (!dates.length) return;

    const series = SOURCES.map((s) => ({
      label: s.label, varName: s.varName,
      values: dates.map((d) => s.val(d) || null),
    }));
    // シーズンをまたぐので年入りラベル(例: 25/12/26)
    const labels = dates.map((d) => d.slice(2).replace(/-/g, "/"));
    lineChart(document.getElementById("chart-tatene"), series, labels, {
      unit: "円/kg", tipTitle: (i) => dates[i],
    });
    renderLegend(document.getElementById("legend-tatene"), series);

    // 相場表テーブル(新しい順に10日分)
    const rows = [];
    dates.slice(-10).reverse().forEach((d) => {
      (seika[d] || []).forEach((r) => {
        rows.push(`<tr><td>${d} 豊洲</td><td>${r.origin} ${r.spec || ""}</td>` +
          `<td>${r.unit_kg}kg入</td><td>${fmt(r.price)}</td><td><b>${fmt(r.price_per_kg)}</b></td></tr>`);
      });
      if (ota[d]) {
        const r = ota[d];
        rows.push(`<tr><td>${d} 大田</td><td>${r.origin}</td>` +
          `<td>${r.unit_kg}kg入</td><td>${fmt(r.high)}</td><td><b>${fmt(r.high_per_kg)}</b></td></tr>`);
      }
      if (tama[d]) {
        const r = tama[d];
        rows.push(`<tr><td>${d} 多摩</td><td>${r.origin} ${r.grade || ""}</td>` +
          `<td>${r.unit_kg}kg入</td><td>${fmt(r.high)}</td><td><b>${fmt(r.high_per_kg)}</b></td></tr>`);
      }
    });
    document.getElementById("table-tatene").innerHTML =
      `<tr><th>日付・市場</th><th>産地・規格</th><th>荷姿</th><th>建値(円/箱)</th><th>kg換算(円/kg)</th></tr>` +
      rows.join("");
  })();

  /* ---------- 月次タブ: 4都市 ---------- */
  (function monthly() {
    const M = D.monthly || {};
    const months = [...new Set(CITIES.flatMap((c) => Object.keys(M[c.key] || {})))].sort();
    if (!months.length) return;
    const labels = months.map((m) => (m.endsWith("-01") ? m : m.slice(5)));

    const priceSeries = CITIES.map((c) => ({
      label: c.label, varName: c.varName,
      values: months.map((m) => (M[c.key] && M[c.key][m] ? M[c.key][m].price : null)),
    }));
    lineChart(document.getElementById("chart-monthly"), priceSeries, labels, {
      unit: "円/kg", tipTitle: (i) => months[i],
    });
    renderLegend(document.getElementById("legend-monthly"), priceSeries);

    const qtySeries = CITIES.map((c) => ({
      label: c.label, varName: c.varName,
      values: months.map((m) => (M[c.key] && M[c.key][m] ? M[c.key][m].qty : null)),
    }));
    lineChart(document.getElementById("chart-qty"), qtySeries, labels, {
      unit: "kg", tipTitle: (i) => months[i],
    });
    renderLegend(document.getElementById("legend-qty"), qtySeries);
  })();

  /* ---------- 月次タブ: 大阪中央青果 産地別 (2018〜) ---------- */
  (function chusei() {
    const C = D.chusei_junbetsu || {};
    const overall = C.overall || {};
    const prefs = C.prefectures || {};
    const el = document.getElementById("chart-chusei");
    const months = [...new Set([
      ...Object.keys(overall),
      ...Object.keys(prefs).flatMap((p) => Object.keys(prefs[p] || {})),
    ])].sort();
    if (!months.length) { el.textContent = "データがありません(まだ蓄積中です)"; return; }
    const labels = months.slice();  // 長期系列なので常に YYYY-MM 表記

    const total = (rec) => (rec && rec.total ? rec.total.price : null);
    const series = [
      { label: "全体平均", varName: "--s-ch-all",
        values: months.map((m) => total(overall[m])) },
      { label: "徳島産", varName: "--s-ch-tokushima",
        values: months.map((m) => total((prefs["徳島"] || {})[m])) },
      { label: "高知産", varName: "--s-ch-kochi",
        values: months.map((m) => total((prefs["高知"] || {})[m])) },
      { label: "和歌山産", varName: "--s-ch-wakayama",
        values: months.map((m) => total((prefs["和歌山"] || {})[m])) },
    ];
    lineChart(el, series, labels, { unit: "円/kg", tipTitle: (i) => months[i] });
    renderLegend(document.getElementById("legend-chusei"), series);
  })();

  /* ---------- 出荷判断タブ(黄玉・冬至玉) ---------- */
  (function hantei() {
    const table = document.getElementById("hantei-table");
    if (!table) return;
    const M = D.monthly || {};
    const MARKETS = [
      { key: "tokyo", label: "東京" },
      { key: "osaka", label: "大阪市" },
      { key: "kyoto", label: "京都" },
    ];
    // 黄玉・冬至玉の対象月(出荷期10月末〜、貯蔵限界1月末)
    const MONTHS = [
      { m: 10, label: "10月(色付き〜)" },
      { m: 11, label: "11月(黄玉フレッシュ)" },
      { m: 12, label: "12月(冬至・要注意)" },
      { m: 1, label: "1月(貯蔵玉)" },
    ];
    // 経費既定値: 1.5kg箱×5箱まとめ発送で段ボール+送料計1,200円 → 240円/箱
    const DEFAULTS = { tama: 12, kg: 1.5, fee: 8, ship: 240 };
    const LS_KEY = "yuzu-hantei-settings";

    const loadSettings = () => {
      try {
        return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(LS_KEY) || "{}") };
      } catch (e) { return { ...DEFAULTS }; }
    };
    const inputs = {
      tama: document.getElementById("set-tama"),
      kg: document.getElementById("set-kg"),
      fee: document.getElementById("set-fee"),
      ship: document.getElementById("set-ship"),
    };

    // 過去シーズンの月別単価一覧(円/kg)を返す: {"tokyo": {11: [1082, 930], ...}, ...}
    // 値は古いシーズン→新しいシーズンの順
    function seasonPrices() {
      const out = {};
      const thisYear = new Date().getFullYear();
      MARKETS.forEach((mk) => {
        out[mk.key] = {};
        MONTHS.forEach(({ m }) => {
          const vals = [];
          for (let seasonY = 2024; seasonY <= thisYear; seasonY++) {
            const y = m >= 10 ? seasonY : seasonY + 1;  // 1月は翌年
            const rec = (M[mk.key] || {})[`${y}-${String(m).padStart(2, "0")}`];
            if (rec && rec.price) vals.push(rec.price);
          }
          out[mk.key][m] = vals;
        });
      });
      return out;
    }

    // 手取り計算: 市場単価(円/kg) → 1玉あたり手取り(円)
    function netPerTama(pricePerKg, s) {
      const grossBox = pricePerKg * s.kg;
      const netBox = grossBox * (1 - s.fee / 100) - s.ship;
      return netBox / s.tama;
    }

    // 入力の許容範囲(手入力の0や極端な値でゼロ除算などを起こさないため)
    const LIMITS = { tama: [1, 50], kg: [0.5, 20], fee: [0, 50], ship: [0, 5000] };

    function render() {
      const s = {};
      for (const k of Object.keys(inputs)) {
        const v = parseFloat(inputs[k].value);
        const [lo, hi] = LIMITS[k];
        s[k] = isNaN(v) ? DEFAULTS[k] : Math.min(hi, Math.max(lo, v));
      }
      try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch (e) { /* 保存不可でも計算は続行 */ }
      const prices = seasonPrices();

      // 市場×月の平均手取りを計算し、最良・次点セルを探す
      let best = null, second = null;
      const cells = {};
      MARKETS.forEach((mk) => {
        MONTHS.forEach(({ m }) => {
          const vals = prices[mk.key][m];
          if (!vals.length) return;
          const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
          const net = netPerTama(avg, s);
          cells[mk.key + "-" + m] = { avg, net, vals };
          const cand = { mk, m, avg, net };
          if (!best || net > best.net) { second = best; best = cand; }
          else if (!second || net > second.net) { second = cand; }
        });
      });

      // 表(セルには平均と年ごとの振れ幅を併記)
      let html = `<tr><th>市場</th>` +
        MONTHS.map((mo) => `<th>${mo.label}</th>`).join("") + `</tr>`;
      MARKETS.forEach((mk) => {
        html += `<tr><td>${mk.label}</td>`;
        MONTHS.forEach(({ m }) => {
          const c = cells[mk.key + "-" + m];
          if (!c) { html += "<td>-</td>"; return; }
          const isBest = best && best.mk.key === mk.key && best.m === m;
          const range = c.vals.length > 1
            ? `${fmt(Math.min(...c.vals))}〜${fmt(Math.max(...c.vals))}円/kg`
            : `${fmt(c.avg)}円/kg (1季のみ)`;
          html += `<td class="${isBest ? "best" : ""}">${fmt(c.net)}円/玉` +
            `<br><span class="unit">相場 ${range}</span></td>`;
        });
        html += `</tr>`;
      });
      table.innerHTML = html;

      // おすすめ文
      const netBoxBest = best ? best.net * s.tama : null;
      // A品直販の参考手取り: 150円/玉、直販は40〜50玉箱をチルド約1,000円で発送(固定の参考値)
      const chokuNet = Math.round(150 - 1000 / 45);
      let reco = "";
      if (best) {
        const seasons = cells[best.mk.key + "-" + best.m].vals;
        // 次点が5%以内なら「ほぼ同水準」として両方示す(税込/税抜の基準差より小さいため)
        const isClose = second && best.net > 0 && (best.net - second.net) / best.net <= 0.05;
        reco += `<div class="reco-box">市場に出すなら <span class="big">${best.mk.label}の${best.m}月</span> が過去実績で最有利です` +
          (isClose ? `(<b>${second.mk.label}の${second.m}月</b> 約${fmt(second.net)}円/玉もほぼ同水準)` : "") + `。<br>` +
          `手取りの目安: <span class="big">約${fmt(best.net)}円/玉</span>(1箱${s.tama}玉で約${fmt(netBoxBest)}円)<br>` +
          `<span class="unit">根拠: 過去${seasons.length}シーズンの${best.m}月平均 ${fmt(best.avg)}円/kg × ${s.kg}kg箱 − 手数料${s.fee}% − 経費${fmt(s.ship)}円/箱</span><br>` +
          `参考: A品直販の手取りは約${fmt(chokuNet)}円/玉(150円/玉、チルド送料按分後)。` +
          (best.net >= chokuNet
            ? `<b>${best.mk.label}の${best.m}月は直販と同等以上の水準</b>です。ただし市場の平均単価は全等級込みなので、傷の多い玉は平均より安くなる点にご注意を。`
            : `市場の最良ケースでも直販より低いため、<b>A品は直販優先・市場は傷物や余剰分</b>という現在の方針が数字の上でも正解です。`) +
          `</div>`;
      } else {
        reco = "データが足りません。シーズンのデータが貯まると表示されます。";
      }
      document.getElementById("hantei-reco").innerHTML = reco;

      document.getElementById("hantei-note").textContent =
        "単価は各市場の公式月次統計(実勢の加重平均)。12月は入荷集中で値崩れしやすく、" +
        "1月は貯蔵玉が品薄になり単価が戻る傾向があります(貯蔵限界1月末の範囲内)。" +
        "建値(相場表)は実勢より高く出るため試算には使っていません。" +
        "経費の初期値240円/箱は「1.5kg箱×5箱まとめ発送で段ボール+送料計1,200円」の按分です。" +
        "発送方法が変わったら1箱あたりに直して入力してください。" +
        "市場ごとに税込/税抜の基準が揃っていない可能性があるため、数%の差は誤差の範囲と考えてください。" +
        "実績はまだ2シーズン分で年による振れが大きく、幅(〜)もあわせて見てください。";

      // シーズン中のライブ計算(10〜1月のみ、大阪の直近実勢)
      const live = document.getElementById("hantei-live");
      const daily = D.osaka_daily || {};
      const dates = Object.keys(daily).sort();
      const nowM = new Date().getMonth() + 1;
      if (![10, 11, 12, 1].includes(nowM) || !dates.length) {
        live.innerHTML = `<p class="note">いまは黄玉のシーズン外です(10月になると、ここに「今日の大阪実勢での手取り」が毎日出ます)。</p>`;
      } else {
        const d = dates[dates.length - 1];
        const mktName = daily[d].honjo ? "本場" : "東部";
        const mkt = daily[d].honjo || daily[d].tobu;
        let q = 0, a = 0;
        (mkt ? mkt.origins : []).forEach((o) => {
          if (o.qty && o.avg_per_kg) { q += o.qty; a += o.qty * o.avg_per_kg; }
        });
        if (q) {
          const p = a / q;
          live.innerHTML = `<div class="reco-box">${d} の大阪・${mktName}実勢 ${fmt(p)}円/kg → ` +
            `いま出すと手取り <span class="big">約${fmt(netPerTama(p, s))}円/玉</span></div>`;
        } else {
          live.innerHTML = `<p class="note">直近の大阪実勢データがありません。</p>`;
        }
      }
    }

    // 初期化
    const s0 = loadSettings();
    for (const k of Object.keys(inputs)) {
      inputs[k].value = s0[k];
      inputs[k].addEventListener("input", render);
    }
    render();
  })();

  /* ---------- 月次タブ: 最新月テーブル ---------- */
  (function latestTable() {
    const M = D.monthly || {};
    const ROWS = [
      { label: "東京(11市場計)", data: M.tokyo },
      { label: "大阪市(本場+東部)", data: M.osaka },
      { label: "京都(第一市場)", data: M.kyoto },
    ];
    const rows = ROWS.map((r) => {
      const cm = r.data || {};
      const ms = Object.keys(cm).sort();
      if (!ms.length) return "";
      const last = ms[ms.length - 1];
      const cur = cm[last];
      const prevYm = (parseInt(last.slice(0, 4)) - 1) + last.slice(4);
      let prevPrice = cm[prevYm] && cm[prevYm].price;
      if (prevPrice == null && cur.prev_year) prevPrice = cur.prev_year.price;
      let yoy = "-";
      if (prevPrice) {
        const pct = ((cur.price - prevPrice) / prevPrice) * 100;
        const cls = pct >= 0 ? "up" : "down";
        yoy = `<span class="${cls}">${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%</span>`;
      }
      return `<tr><td>${r.label}</td><td>${last}</td><td>${fmt(cur.qty)} kg</td>` +
             `<td><b>${fmt(cur.price)}</b> 円/kg</td><td>${yoy}</td></tr>`;
    });
    document.getElementById("table-monthly").innerHTML =
      `<tr><th>市場</th><th>最新月</th><th>取扱数量</th><th>平均単価</th><th>単価 前年同月比</th></tr>` +
      rows.join("");
  })();
})();

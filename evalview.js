// 평가 진단 리포트 그리기 (report.html에서 product === "eval" 또는 "evalpro"일 때. 실전판 절은 evalpro.js)
//  report.html의 $, esc, n, MK, LOGO, kpi, table 을 그대로 씀
function evalChart(R) {
  const A = R.areas, W = 800, H = 300, top = 50, base = 250, lo = 50; // 50~100점 구간
  const y = (v) => base - (Math.max(lo, Math.min(100, v)) - lo) * ((base - top) / (100 - lo));
  const gw = (W - 70) / A.length, bw = Math.min(46, gw / 3.6);
  const sets = [["me", "#c8762f"], ["nat", "#9fb8aa"], ["natA", "#2f6b4f"]];
  let s = `<svg viewBox="0 0 ${W} ${H + 20}" width="100%" role="img" aria-label="영역별 점수 비교 그래프"><g font-size="13" fill="#5d6a62">`;
  for (const v of [50, 75, 100]) s += `<line x1="60" y1="${y(v)}" x2="${W - 10}" y2="${y(v)}" stroke="${v === 50 ? "#e4ded2" : "#eee9df"}" ${v === 50 ? "" : 'stroke-dasharray="3 3"'}/><text x="50" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  s += `</g><g font-size="12" text-anchor="middle" font-weight="700">`;
  A.forEach((a, i) => {
    const cx = 60 + gw * i + gw / 2;
    sets.forEach(([k, c], j) => {
      const v = k === "me" ? a.v : a[k]; if (v == null) return;
      const x = cx + (j - 1) * (bw + 4) - bw / 2;
      s += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${base - y(v)}" fill="${c}" rx="3"/><text x="${x + bw / 2}" y="${y(v) - 6}" fill="${k === "nat" ? "#5d6a62" : c}">${Number(v).toFixed(1)}</text>`;
    });
    s += `<text x="${cx}" y="${base + 24}" font-size="14" fill="#1f2a24" font-weight="600">${esc(a.k)}</text>`;
  });
  s += `</g><text x="${W - 10}" y="${H + 14}" font-size="11" text-anchor="end" fill="#5d6a62">각 영역 100점 환산 · 50점 아래는 잘라서 표시 · © 케어온길</text></svg>`;
  return s;
}

function renderEval(R) {
  const I = R.inst, M = R.me, G = R.goal, Gr = R.groups, A = R.areas;
  const f1 = (v) => (v == null ? "–" : Number(v).toFixed(1));
  const fp = (v) => (v == null ? "–" : Number.isInteger(+v) ? String(+v) : f1(v)); // 배점·기준점은 정수면 소수점 없이
  const df = (v, b) => (v == null || b == null ? "–" : `<span class="${v - b < 0 ? "neg" : "pos"}">${v - b < 0 ? "−" : "+"}${Math.abs(v - b).toFixed(1)}</span>`);
  const weak = A.find((a) => a.k === R.weak);
  const place = `${I.sido_nm} ${I.sgg_nm}`.trim();
  document.title = `${R.product_nm || "평가 진단 리포트"} — ${I.name} | 케어온길`;

  let h = `<p class="brand">${LOGO}<span><b>케어온길 비즈</b> · ${esc(R.product_nm || "평가 진단 리포트")}</span><span class="tag">신청번호 ${esc(R.no)}</span></p>
    <h1>${esc(I.name)}</h1>
    <p class="meta">${esc(place)} · ${esc(I.kind_nm)}${M.size ? ` · ${esc(M.size)}` : ""} · ${esc(M.round)} (${esc(M.eval_date)}) 기준 · 발행 ${new Date(R.made_at).toLocaleDateString("ko-KR")}</p>`;

  // 핵심 숫자
  const gapTxt = G.cut == null ? "–" : G.gap <= 0 ? "도달" : `${f1(G.gap)}점`;
  h += `<div class="kpis k4">${kpi("현재 등급", esc(M.grade || "–"), "국민건강보험공단 평가")}${kpi("평가 총점", f1(M.score), "100점 만점")}${kpi(`${esc(G.label)}까지`, gapTxt, G.cut != null ? `기준 ${fp(G.cut)}점` : "")}${kpi("비교 순위 (총점)", `${n(R.scoreRank.rank)}위`, `${n(R.scoreRank.of)}곳 중 · 상위 ${R.scoreRank.top}%`)}</div>`;

  // 한 줄 진단
  const above = A.filter((a) => a.nat != null && a.v >= a.nat).length;
  let one = `${A.length}개 영역 중 ${above}개가 ${esc(R.peerNm)} 평균 이상입니다.`;
  if (weak) one += ` 가장 보강할 영역은 <b>${esc(weak.k)}(${f1(weak.v)}점)</b>입니다. A등급 기관 평균보다 ${f1((weak.natA ?? weak.nat) - weak.v)}점 낮고, 배점 ${fp(weak.pts)}점 중 약 ${f1(weak.lost)}점을 놓쳤습니다.`;
  if (G.cut != null && G.gap > 0) one += G.best ? ` <b>${esc(G.best)}</b>에서 약 ${f1(G.gap)}점(배점 기준)을 더 얻으면 ${esc(G.label)} 기준에 닿습니다.` : ` 한 영역만으로는 부족해, 여러 영역을 함께 올려야 ${esc(G.label)} 기준에 닿습니다.`;
  h += `<div class="lead"><b>한 줄 진단</b> · ${one}</div>`;

  // ① 영역별 비교
  h += `<h2 class="h2m"><span>① 영역별 점수 비교</span>${MK()}</h2>
    <p class="small muted" style="margin:0 0 4px"><span style="color:#c8762f">■</span> 우리 기관 &nbsp; <span style="color:#9fb8aa">■</span> ${esc(R.peerNm)} 전국 평균 (${n(Gr.nat?.n)}곳) &nbsp; <span style="color:#2f6b4f">■</span> 그중 A등급 평균 (${n(Gr.natA?.n)}곳)</p>
    <div class="chart">${evalChart(R)}</div>`;
  const cols = [["sgg", `${I.sgg_nm} 평균`], ["sido", `${I.sido_nm} 평균`], ["nat", "전국 평균"], ["natA", "A등급 평균"]].filter(([k]) => Gr[k]);
  h += table(["영역 (배점)", "우리 기관", ...cols.map(([, t]) => esc(t)), "전국 순위"],
    A.map((a) => `<tr class="${a.k === R.weak ? "me" : ""}"><td>${esc(a.k)} (${fp(a.pts)}점)</td><td>${f1(a.v)}</td>${cols.map(([k]) => `<td>${f1(a[k])} <small>${df(a.v, a[k])}</small></td>`).join("")}<td>${n(a.rank)}위 <small class="muted">/ ${n(a.of)}</small></td></tr>`)
      .concat(`<tr><td><b>총점</b></td><td><b>${f1(M.score)}</b></td>${cols.map(([k]) => `<td>${f1(Gr[k].score)} <small>${df(M.score, Gr[k].score)}</small></td>`).join("")}<td>${n(R.scoreRank.rank)}위 <small class="muted">/ ${n(R.scoreRank.of)}</small></td></tr>`));
  h += `<p class="small muted">괄호 속 숫자는 우리 기관과의 차이입니다(+면 우리가 높음). 비교 대상 수: ${cols.map(([k, t]) => `${esc(t.replace(" 평균", ""))} ${n(Gr[k].n)}곳`).join(" · ")}. 3곳(시·도는 5곳) 미만이면 평균을 보여 드리지 않습니다.</p>`;

  // ② 목표까지
  h += `<h2 class="h2m"><span>② ${esc(G.label)}까지 무엇을 올리면 되나</span>${MK()}</h2>`;
  if (G.cut == null) h += `<p>이미 비교 대상 중 최상위권입니다. 아래 점검표로 놓친 점수가 없는지 확인해 현재 등급을 지키시면 됩니다.</p>`;
  else if (G.gap <= 0) h += `<p>점수로는 이미 ${esc(G.label)} 기준(${f1(G.cut)}점) 이상입니다. 등급이 점수보다 낮게 나왔다면 행정처분 등의 사유로 조정되었을 수 있습니다.</p>`;
  else {
    h += `<p>${G.type === "grade" ? `${esc(G.label)}은 <b>총점 ${G.cut}점 이상</b>입니다(절대평가).` : `같은 비교 대상의 <b>상위 20% 점수는 ${f1(G.cut)}점</b>입니다. 공단은 급여 종류별 상위 20% 안의 최우수기관에 가산금을 줍니다.`} 모자란 <b>${f1(G.gap)}점</b>을 한 영역에서만 채운다면 영역별로 이만큼 필요합니다.</p>`;
    h += table(["영역", "필요한 상승 (100점 환산)", "배점 기준", "올릴 여유", "판단"], G.each.map((e) => { const a = A.find((x) => x.k === e.k); return `<tr class="${e.k === G.best ? "me" : ""}"><td>${esc(e.k)}</td><td>+${f1(e.need)}</td><td>약 ${f1(G.gap)}점 / ${fp(a.pts)}점</td><td>${f1(e.room)}</td><td class="l">${e.k === G.best ? "<b>가장 현실적</b>" : e.ok ? (e.room - e.need < 3 ? "가능하나 여유 적음" : "가능") : "혼자로는 부족"}</td></tr>`; }));
    h += `<p class="small muted">'필요한 상승'은 그 영역 점수(100점 환산)를 얼마나 올려야 하는지, '배점 기준'은 그 영역 배점 중 몇 점을 더 얻어야 하는지입니다. 실제로는 여러 영역을 조금씩 함께 올리는 것이 보통입니다.</p>`;
    if (R.next) h += `<p class="small muted">이 계산은 직전 평가(옛 기준)의 영역으로 한 것입니다. 다음 평가는 새 기준이라 영역이 다르지만, 모자란 점수의 크기와 약한 분야를 가늠하는 데 참고하실 수 있습니다.</p>`;
  }

  // ③ 실전판: 자가진단·지표별 가이드·연간 달력 / 기본판: 지표 점검표
  const NO = "①②③④⑤⑥⑦⑧⑨⑩";
  let sn = 3; // 다음 절 번호(0부터)
  if (R.guide && window.evalProSections) {
    const pro = window.evalProSections(R, 2); h += pro.html; sn = pro.next;
  } else {
  // ③ 점검표
    h += `<h2 class="h2m"><span>③ 지표 점검표</span>${MK()}</h2>`;
    if (R.check) {
      const order = [...A].sort((a, b) => (a.k === R.weak ? -1 : b.k === R.weak ? 1 : b.lost - a.lost));
      h += `<p class="small muted">「장기요양기관 평가방법 등에 관한 고시」 별표1의 지표입니다. 놓친 점수가 큰 영역부터 실었습니다. 놓친 지표를 기관 안에서 표시해 보세요. 세부 평가기준은 공단 평가매뉴얼을 따릅니다.</p>`;
      order.forEach((a, i) => {
        const L = R.check[a.k] || []; if (!L.length) return;
        const big = [...L].sort((x, y) => y[2] - x[2]).slice(0, 2).map((x) => x[1]);
        const body = `<ul style="list-style:none;padding:0;margin:6px 0">${L.map(([no, nm, pt]) => `<li style="display:flex;gap:10px;padding:6px 0;border-bottom:1px dashed var(--line)"><span style="flex:0 0 16px;height:16px;border:2px solid var(--grey);border-radius:4px;margin-top:4px"></span><span>${esc(no)}. ${esc(nm)}</span><span style="margin-left:auto;white-space:nowrap" class="${pt >= 3 ? "" : "muted"}">${pt >= 3 ? `<b style="color:#c8762f">${pt}점</b>` : `${pt}점`}</span></li>`).join("")}</ul><p class="small">먼저 볼 지표: 배점이 큰 <b>${big.map(esc).join("·")}</b></p>`;
        h += i === 0 ? `<h3>${esc(a.k)} — 우리 ${f1(a.v)}점 · 놓친 점수 약 ${f1(a.lost)}점</h3>${body}` : `<details><summary><b>${esc(a.k)}</b> — 우리 ${f1(a.v)}점 · 놓친 점수 약 ${f1(a.lost)}점</summary>${body}</details>`;
      });
    } else if (R.next && !R.next.pending) {
      // 재가: 다음 평가(2026년 새 기준) 지표
      const all = R.next.areas.flatMap((a) => a.items.map(([no, nm, pt, nw]) => ({ a: a.k, no, nm, pt, nw })));
      const top = [...all].sort((x, y) => y.pt - x.pt || +x.no - +y.no).slice(0, 6), fresh = all.filter((x) => x.nw);
      h += `<div class="note"><b>다음 평가는 기준이 바뀝니다.</b> 재가급여 평가는 ${R.next.year}년부터 영역이 5개에서 ${R.next.areas.length}개로, 지표가 크게 줄고 새 지표가 생겼습니다. 위 ①·②의 비교는 <b>직전 평가(옛 기준)</b> 점수로 한 것이고, 다음 평가는 아래 <b>새 기준</b>으로 받습니다.</div>`;
      h += `<p class="small muted">공단 「${R.next.year}년 장기요양기관 재가급여 평가매뉴얼」(${esc(I.kind_nm)})의 지표와 배점입니다. 세부 평가기준은 매뉴얼 원문을 따릅니다.</p>`;
      h += `<h3>먼저 챙길 지표</h3><ul class="small"><li><b>배점이 큰 지표:</b> ${top.map((x) => `${esc(x.nm)} ${x.pt}점`).join(" · ")}</li>${fresh.length ? `<li><b>새로 생긴 지표(★):</b> ${fresh.map((x) => `${esc(x.nm)} ${x.pt}점`).join(" · ")} — 이전 평가에 없던 지표라 준비가 덜 된 기관이 많습니다.</li>` : ""}</ul>`;
      R.next.areas.forEach((a, i) => {
        const body = `<ul style="list-style:none;padding:0;margin:6px 0">${a.items.map(([no, nm, pt, nw]) => `<li style="display:flex;gap:10px;padding:6px 0;border-bottom:1px dashed var(--line)"><span style="flex:0 0 16px;height:16px;border:2px solid var(--grey);border-radius:4px;margin-top:4px"></span><span>${esc(no)}. ${esc(nm)}${nw ? ' <b style="color:#c8762f">★신설</b>' : ""}</span><span style="margin-left:auto;white-space:nowrap" class="${pt >= 5 ? "" : "muted"}">${pt >= 5 ? `<b style="color:#c8762f">${pt}점</b>` : `${pt}점`}</span></li>`).join("")}</ul>`;
        h += i === 0 ? `<details open><summary><b>${esc(a.k)}</b> — 배점 ${a.pts}점 · 지표 ${a.items.length}개</summary>${body}</details>` : `<details><summary><b>${esc(a.k)}</b> — 배점 ${a.pts}점 · 지표 ${a.items.length}개</summary>${body}</details>`;
      });
    } else {
      h += `<p>이 급여 종류의 지표별 점검표는 준비 중입니다. ${R.next ? "재가급여 평가는 2026년부터 영역과 지표가 바뀌었으니, " : ""}약한 영역(<b>${esc(R.weak || "")}</b>)의 지표는 공단 「장기요양기관 평가매뉴얼」에서 확인하실 수 있습니다.</p>`;
    }
  }

  // ④ 평가 이력
  if (R.hist?.length) {
    h += `<h2 class="h2m"><span>${NO[sn++]} 우리 기관 평가 이력</span>${MK()}</h2>`;
    h += table(["회차", "평가일", "등급", "총점"], R.hist.map((e) => `<tr><td>${esc(e.round)}</td><td>${esc(e.eval_date)}</td><td>${esc(e.grade || "–")}</td><td>${f1(e.score)}</td></tr>`));
    if (R.hist.length > 1) h += `<p class="small muted">평가 회차마다 영역 구성과 기준이 바뀌어(2025년 시설급여부터 5개 → 4개 영역) 점수를 그대로 비교하기는 어렵습니다. 등급 흐름을 참고로 보세요. 직전보다 등급이 크게 오른 기관에는 품질개선 가산금이 있습니다.</p>`;
  }

  // ⑤ 비교 대상·자료
  const g = R.grades, gt = Object.values(g).reduce((s, x) => s + x, 0);
  h += `<h2 class="h2m"><span>${NO[sn++]} 비교 대상과 자료 안내</span>${MK()}</h2><ul class="small">
    <li><b>비교 대상:</b> ${esc(R.peerRound)}를 받은 전국 ${esc(I.kind_nm)} 중 ${esc(R.peerNm)} ${n(gt)}곳입니다(우리 기관 제외). 등급 분포는 A ${n(g.A)} · B ${n(g.B)} · C ${n(g.C)} · D ${n(g.D)} · E ${n(g.E)}곳입니다.</li>
    <li><b>배점:</b> ${R.pts === "고시" ? "「장기요양기관 평가방법 등에 관한 고시」 별표1의 영역 배점입니다." : R.pts === "추정" ? "이 급여 종류는 공개된 영역 점수와 총점으로 케어온길이 추정한 값입니다. 실제 배점과 조금 다를 수 있습니다." : "영역 배점을 같게 가정했습니다."}</li>
    <li><b>자료:</b> 국민건강보험공단 「장기요양기관 평가 결과」(공공데이터포털). 영역 점수는 100점 만점으로 환산된 값이며, 총점에는 가점 등이 더해질 수 있어 영역별 계산과 조금 다를 수 있습니다.</li>
    <li>등급은 절대평가(A 90점 · B 80점 · C 70점 · D 60점 이상)이며, 행정처분이나 부당청구가 있으면 점수와 관계없이 낮아질 수 있습니다. 이 리포트는 공개 자료로 만든 참고용으로, 공단의 평가나 컨설팅을 대신하지 않습니다.</li></ul>`;

  $("#doc").innerHTML = h; $("#doc").hidden = false; $("#msg").hidden = true;
  if (R.guide && window.evalProInit) window.evalProInit(R);
}

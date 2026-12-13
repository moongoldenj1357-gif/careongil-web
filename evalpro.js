// 평가 진단 실전판 (product === "evalpro") — 자가진단 계산기 · 지표별 점수 따는 법 · 연간 준비 달력
//  report.html의 $, esc, MK 를 씀. renderEval이 window.evalProSections(R, 번호)를 불러 ③ 자리에 끼워 넣음.
(() => {
  const CUTS = [["A", 90], ["B", 80], ["C", 70], ["D", 60]];
  const CYC = ["매일", "매주", "매월", "분기", "반기", "매년", "신규 시", "기한 내"];
  const fp = (v) => (v == null ? "–" : Number.isInteger(+v) ? String(+v) : (+v).toFixed(2).replace(/0$/, ""));
  const gradeOf = (s) => (CUTS.find(([, c]) => s >= c) || ["E"])[0];
  const short = (t, n = 46) => (t.length > n ? t.slice(0, n - 1) + "…" : t);

  // 기준 하나의 선택지: 단순(충족/미충족) 또는 단계 점수(표본 비율·항목 수 등)
  function optsOf(x, c) {
    const g = x.grades && x.grades[c.c];
    if (g && g.length > 1) return g.map(([v, t]) => ({ v, t })).concat(g.some(([v]) => v === 0) ? [] : [{ v: 0, t: "미충족" }]);
    return [{ v: c.p, t: "충족" }, { v: 0, t: "미충족" }];
  }
  function jointOpts(x) {
    const g = (x.grades && (x.grades["①"] || Object.values(x.grades)[0])) || [[x.pts, "모두 충족"]];
    return g.map(([v, t]) => ({ v, t })).concat(g.some(([v]) => v === 0) ? [] : [{ v: 0, t: "미흡" }]);
  }

  function qaBlock(L, G, open) {
    if (!(L || []).length) return "";
    return `<div class="qa">${open ? "" : `<p class="small"><b>공단 Q&A</b> <span class="muted">자주 묻는 질문 ${L.length}건</span></p>`}${L.map((q) => `<div class="qai"><p class="small"><b>Q${q.n}.</b> ${esc(q.q)}${q.neg ? ' <span class="tag" style="background:#fbe9e5;color:#b4432f;margin:0">불인정 주의</span>' : ""}</p><ul class="small">${q.a.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>`).join("")}<p class="small muted">출처: 국민건강보험공단 「${esc(G.qa_src || "")}」</p></div>`;
  }

  window.evalProSections = function (R, num) {
    const G = R.guide; if (!G) return { html: "", next: num };
    const no = (k) => "①②③④⑤⑥⑦⑧⑨⑩"[k];
    let h = "";

    // ③ 자가진단 계산기
    h += `<h2 class="h2m"><span>${no(num)} 자가진단 점수 계산기</span>${MK()}</h2>
      <div class="lead small">${esc(G.label)} 기준입니다. 모든 기준이 <b>충족</b>으로 체크된 상태에서 시작합니다. 우리 기관이 <b>아직 갖추지 못한 기준의 체크를 빼면</b> 예상 총점과 등급이 바로 바뀌고, 아래에 <b>점수를 가장 많이 올리는 보완 순서</b>가 나옵니다. 체크 내용은 이 기기에만 저장됩니다.</div>
      <div class="kpis k4" id="spK"></div>
      <p class="noprint" style="margin:6px 0"><button type="button" class="more" data-sp="all">모두 충족으로</button> · <button type="button" class="more" data-sp="none">모두 미충족으로</button></p>
      <div id="spList"></div>
      <h3>점수를 가장 많이 올리는 보완 순서</h3><div id="spFix"></div>
      <p class="small muted">기준별 배점은 매뉴얼의 채점기준을 따랐습니다. 직원·수급자 면담과 표본 평가는 평가 당일 결과에 따라 달라질 수 있어, 실제 점수와 차이가 날 수 있습니다. 가점·감점, 행정처분에 따른 등급 조정은 반영하지 않았습니다.</p>`;
    num++;

    // ④ 지표별 점수 따는 법
    h += `<h2 class="h2m"><span>${no(num)} 지표별 점수 따는 법</span>${MK()}</h2>
      <p class="small muted">공단 「${esc(G.src)}」에서 지표마다 <b>기준별 배점, 해야 하는 주기, 기록에 꼭 들어가야 할 항목(필수사항), 인정되지 않는 경우</b>를 뽑아 정리했습니다.${G.qa_src ? ` 현장에서 자주 묻는 질문은 공단 「${esc(G.qa_src)}」의 답변을 해당 지표 아래에 붙였습니다(<b style="color:#b4432f">불인정 주의</b> 표시는 인정되지 않는 사례가 들어 있는 답변).` : ""} 세부 기준은 매뉴얼과 공단 안내 원문이 우선입니다.</p>`;
    for (const area of G.areas) {
      const L = G.items.filter((x) => x.area === area.k);
      h += `<h3>${esc(area.k)} <span class="muted small">배점 ${area.pts}점 · 지표 ${L.length}개</span></h3>`;
      for (const x of L) {
        const crit = x.crit.map((c) => `<tr><td>${esc(c.c)}</td><td class="l">${c.who ? `<span class="muted small">[${esc(c.who)}]</span> ` : ""}${esc(c.t)}${x.grades && x.grades[c.c] && x.grades[c.c].length > 1 ? `<div class="small muted">${x.grades[c.c].map(([v, t]) => `${fp(v)}점: ${esc(t)}`).join(" · ")}</div>` : ""}</td><td>${c.cy ? `<span class="tag" style="background:#e6f0ea;color:#2f6b4f;margin:0">${esc(c.cy)}</span>` : ""}</td><td>${x.joint ? "" : fp(c.p) + "점"}</td></tr>`).join("");
        const jointNote = x.joint && x.grades ? `<p class="small">이 지표는 기준 ${esc(x.crit.map((c) => c.c).join(""))}을 <b>모두 함께</b> 봅니다: ${(Object.values(x.grades)[0] || []).map(([v, t]) => `${fp(v)}점 ${esc(t)}`).join(" · ")}</p>` : "";
        h += `<details class="evg"><summary><b>${esc(x.no)}. ${esc(x.nm)}</b> ${x.new ? '<b style="color:#c8762f">★신설</b> ' : ""}<span class="muted small">${fp(x.pts)}점${(x.qa || []).length ? ` · Q&A ${x.qa.length}` : ""}</span></summary>
          <div class="tbl"><table><tr><th>기준</th><th class="l">해야 할 일</th><th>주기</th><th>점수</th></tr>${crit}</table></div>${jointNote}
          ${(x.must || []).length ? `<p class="small"><b>기록 필수사항</b> · ${x.must.map(esc).join("<br>")}</p>` : ""}
          ${(x.tips || []).length ? `<p class="small"><b>이런 경우 인정되지 않습니다</b></p><ul class="small">${x.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
          ${qaBlock(x.qa, G)}
          ${x.period ? `<p class="small muted">지표적용기간: ${esc(x.period)}${x.na ? ` · ${esc(x.na)}` : ""}</p>` : ""}</details>`;
      }
    }
    if ((G.qa_common || []).length) h += `<h3>평가 전반 Q&A <span class="muted small">서명·표본·휴직·기한 계산 등 모든 지표에 해당</span></h3><details class="evg"><summary><b>평가 전반에 대한 공단 답변</b> <span class="muted small">Q&A ${G.qa_common.length}</span></summary>${qaBlock(G.qa_common, G, true)}</details>`;
    num++;

    // ⑤ 연간 준비 달력
    const by = {}; for (const c of CYC) by[c] = [];
    for (const x of G.items) for (const c of x.crit) if (c.cy && by[c.cy]) by[c.cy].push({ x, c });
    h += `<h2 class="h2m"><span>${no(num)} 연간 준비 달력</span>${MK()}</h2>
      <p class="small muted">평가는 <b>평가 당일까지 쌓인 기록</b>으로만 인정됩니다. 기준 문장에 적힌 주기를 모아, 언제 무엇을 해 두어야 하는지 정리했습니다. 분기·반기·연 1회는 회계연도(1~12월) 기준입니다.</p>`;
    h += `<div class="tbl"><table><tr><th>주기</th><th class="l">해 둘 일 (지표 · 점수)</th></tr>${CYC.filter((c) => by[c].length).map((c) => `<tr><td><b>${esc(c)}</b><div class="small muted">${by[c].length}건</div></td><td class="l">${by[c].map(({ x, c: cc }) => `<div style="margin:3px 0">· ${esc(short(cc.t))} <span class="muted small">(${esc(x.nm)}${x.joint ? "" : " " + fp(cc.p) + "점"})</span></div>`).join("")}</td></tr>`).join("")}</table></div>`;
    num++;
    return { html: h, next: num };
  };

  // 계산기 동작 (본문을 그린 뒤 report.html이 부름)
  window.evalProInit = function (R) {
    const G = R.guide; if (!G) return;
    const KEY = "cog_selfcheck_" + (R.no || "x");
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
    const rows = [];
    for (const x of G.items) {
      if (x.joint) rows.push({ id: x.no + "-J", x, opts: jointOpts(x), label: `기준 ${x.crit.map((c) => c.c).join("")} 모두` });
      else for (const c of x.crit) rows.push({ id: x.no + "-" + c.c, x, c, opts: optsOf(x, c), label: c.c + " " + short(c.t, 60) });
    }
    const max = (r) => Math.max(...r.opts.map((o) => o.v));
    const val = (r) => (r.id in saved ? +saved[r.id] : max(r));
    const list = document.getElementById("spList"), fix = document.getElementById("spFix"), K = document.getElementById("spK");
    let html = "";
    for (const area of G.areas) {
      html += `<details class="evg"${area === G.areas[0] ? " open" : ""}><summary><b>${esc(area.k)}</b> <span class="muted small" data-sa="${esc(area.k)}"></span></summary>`;
      for (const r of rows.filter((r) => r.x.area === area.k)) {
        const simple = r.opts.length === 2 && r.opts[1].v === 0;
        html += `<div class="sprow" style="display:flex;gap:8px;align-items:flex-start;padding:5px 0;border-bottom:1px dashed var(--line)">
          ${simple ? `<input type="checkbox" data-id="${r.id}" ${val(r) > 0 ? "checked" : ""} style="margin-top:4px">` : `<select data-id="${r.id}" style="max-width:140px">${r.opts.map((o) => `<option value="${o.v}" ${o.v === val(r) ? "selected" : ""}>${fp(o.v)}점 ${esc(short(o.t, 14))}</option>`).join("")}</select>`}
          <span style="flex:1"><span class="muted small">${esc(r.x.no)}. ${esc(r.x.nm)}</span><br>${esc(r.label)}</span><span class="small" style="white-space:nowrap">${fp(max(r))}점</span></div>`;
      }
      html += `</details>`;
    }
    list.innerHTML = html;
    function calc() {
      const tot = rows.reduce((s, r) => s + val(r), 0), maxTot = rows.reduce((s, r) => s + max(r), 0);
      const score = maxTot ? (tot / maxTot) * 100 : 0; // 해당없음 없이 100점 만점
      const g = gradeOf(score), nx = [...CUTS].reverse().find(([, c]) => c > score);
      K.innerHTML = `<div class="kpi"><small>예상 총점</small><b>${score.toFixed(1)}</b><span>100점 만점</span></div><div class="kpi"><small>예상 등급</small><b>${g}</b><span>절대평가 기준</span></div><div class="kpi"><small>놓친 점수</small><b>${(maxTot - tot).toFixed(1)}</b><span>${rows.filter((r) => val(r) < max(r)).length}개 기준</span></div><div class="kpi"><small>${nx ? nx[0] + "등급까지" : "최고 등급"}</small><b>${nx ? (nx[1] - score).toFixed(1) + "점" : "A"}</b><span>${R.me ? `실제 직전 평가 ${R.me.grade} ${(+R.me.score).toFixed(1)}점` : ""}</span></div>`;
      for (const area of G.areas) {
        const rs = rows.filter((r) => r.x.area === area.k), a = rs.reduce((s, r) => s + val(r), 0), m = rs.reduce((s, r) => s + max(r), 0);
        const el = list.querySelector(`[data-sa="${CSS.escape(area.k)}"]`); if (el) el.textContent = `${fp(+a.toFixed(2))} / ${fp(m)}점`;
      }
      const miss = rows.filter((r) => val(r) < max(r)).map((r) => ({ r, gain: max(r) - val(r) })).sort((a, b) => b.gain - a.gain);
      if (!miss.length) { fix.innerHTML = `<p>체크한 대로라면 놓친 기준이 없습니다. 평가 당일 기록이 모두 갖춰져 있는지 '지표별 점수 따는 법'의 필수사항으로 한 번 더 확인해 보세요.</p>`; return; }
      let run = score, crossed = false;
      fix.innerHTML = `<div class="tbl"><table><tr><th>순서</th><th class="l">보완할 기준</th><th>오르는 점수</th><th>누적 예상</th></tr>${miss.slice(0, 15).map((m, i) => {
        run += (m.gain / maxTot) * 100; const gg = gradeOf(run); const mark = !crossed && nx && run >= nx[1]; if (mark) crossed = true;
        return `<tr class="${mark ? "me" : ""}"><td>${i + 1}</td><td class="l"><span class="muted small">${esc(m.r.x.no)}. ${esc(m.r.x.nm)}</span><br>${esc(m.r.label)}</td><td>+${(m.gain / maxTot * 100).toFixed(2)}</td><td>${run.toFixed(1)} (${gg})${mark ? " ← 다음 등급" : ""}</td></tr>`;
      }).join("")}</table></div>${miss.length > 15 ? `<p class="small muted">그 밖에 ${miss.length - 15}개 기준이 더 있습니다.</p>` : ""}`;
    }
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };
    list.addEventListener("change", (e) => {
      const id = e.target.dataset.id; if (!id) return;
      const r = rows.find((r) => r.id === id);
      saved[id] = e.target.type === "checkbox" ? (e.target.checked ? max(r) : 0) : +e.target.value;
      save(); calc();
    });
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-sp]"); if (!b) return;
      for (const r of rows) saved[r.id] = b.dataset.sp === "all" ? max(r) : 0;
      save();
      list.querySelectorAll("input[data-id]").forEach((el) => (el.checked = b.dataset.sp === "all"));
      list.querySelectorAll("select[data-id]").forEach((el) => { const r = rows.find((r) => r.id === el.dataset.id); el.value = String(b.dataset.sp === "all" ? max(r) : 0); });
      calc();
    });
    calc();
    // 인쇄할 때는 접힌 내용을 모두 펼침
    window.addEventListener("beforeprint", () => document.querySelectorAll("details.evg").forEach((d) => (d.open = true)));
  };
  // 실전판 단독 화면 (평가 결과가 없어도 됨)
  window.renderEvalPro = function (R) {
    const I = R.inst, M = R.me, G = R.guide;
    const place = `${I.sido_nm} ${I.sgg_nm}`.trim();
    document.title = `평가 진단 실전판 — ${I.name} | 케어온길`;
    const nCrit = G.items.reduce((s, x) => s + x.crit.length, 0), nQA = G.items.reduce((s, x) => s + (x.qa || []).length, 0) + (G.qa_common || []).length, nNew = G.items.filter((x) => x.new).length;
    let h = `<p class="brand">${LOGO}<span><b>케어온길 비즈</b> · 평가 진단 실전판</span><span class="tag">신청번호 ${esc(R.no)}</span></p>
      <h1>${esc(I.name)}</h1>
      <p class="meta">${esc(place)} · ${esc(I.kind_nm)} · ${esc(G.label)} 기준 · 발행 ${new Date(R.made_at).toLocaleDateString("ko-KR")}</p>
      <div class="kpis k4"><div class="kpi"><small>직전 평가</small><b>${M ? esc(M.grade || "–") : "없음"}</b><span>${M ? `${esc(M.round)} · ${(+M.score).toFixed(1)}점` : "아직 평가 전 (신규 기관 등)"}</span></div>
      <div class="kpi"><small>평가 지표</small><b>${G.items.length}개</b><span>영역 ${G.areas.length}개 · 100점</span></div>
      <div class="kpi"><small>점검할 기준</small><b>${nCrit}개</b><span>배점·주기 정리${nQA ? ` · 공단 Q&A ${nQA}건` : ""}</span></div>
      <div class="kpi"><small>새로 생긴 지표</small><b>${nNew}개</b><span>★ 표시</span></div></div>
      <div class="lead"><b>이렇게 쓰세요</b> · ① 계산기에서 우리 기관이 아직 못 갖춘 기준의 체크를 빼면 예상 점수·등급과 <b>가장 효율적인 보완 순서</b>가 나옵니다. ② 보완할 기준은 '지표별 점수 따는 법'에서 필수사항·감점 사례와 <b>공단 Q&A 답변</b>을 확인합니다. ③ '연간 준비 달력'대로 기록을 쌓아 두면 평가 당일 인정받을 수 있습니다.${M && G.year >= 2026 && I.kind !== "home" ? `<br><span class="small muted">직전 평가(${esc(M.round)})는 예전 기준이고, 이 리포트는 다음 평가에 쓰이는 ${G.year}년 새 기준으로 만들었습니다.</span>` : ""}</div>`;
    const pro = window.evalProSections(R, 0);
    h += pro.html;
    h += `<h2 class="h2m"><span>${"①②③④⑤⑥"[pro.next]} 자료 안내</span>${MK()}</h2><ul class="small">
      <li><b>자료:</b> 국민건강보험공단 「${esc(G.src)}」의 평가지표·평가기준·채점기준·확인방법을 케어온길이 정리했습니다. ${G.qa_src ? ` 지표별 Q&A는 공단 「${esc(G.qa_src)}」에서 옮겼습니다(코로나19 한시 적용 등 지난 내용은 뺐습니다).` : ""} 매뉴얼이 바뀌거나 공단의 새 안내가 나오면 원문이 우선입니다.</li>
      <li>등급은 절대평가(A 90점 · B 80점 · C 70점 · D 60점 이상)이며, 행정처분이나 부당청구가 있으면 점수와 관계없이 낮아질 수 있습니다.</li>
      <li>이 리포트는 공개 자료로 만든 준비 도구로, 공단의 평가나 컨설팅을 대신하지 않고 등급 상승을 보장하지 않습니다.</li></ul>`;
    $("#doc").innerHTML = h; $("#doc").hidden = false; $("#msg").hidden = true;
    window.evalProInit(R);
  };
})();

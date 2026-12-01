// 케어온길 비즈 · 복지용구사업소 창업 입지 참고 (무료, 검색엔진용 서버 렌더 페이지)
//  /biz/tool          → /api/biztool            시·도별 복지용구사업소 수와 고령 인구 대비 밀도
//  /biz/tool/{sido}   → /api/biztool?sido=41    시·군·구별 비교 (사업소 수·65세 이상 1만 명당·재가기관 수·최근 3년 신규)
//  자료: ltc_insts(공단 장기요양기관, kind=tool·재가 종류), pop_sgg(행안부 주민등록 인구). 하루 캐시.
//  /biz(상품·결제 화면)는 건드리지 않음.
import { sb } from "../lib/db.js";
import { esc, num, page, send, regionNames } from "./area.js";

export const config = { maxDuration: 60 };
const HOME = ["visit_care", "daycare", "visit_bath", "visit_nurse", "short"];
async function all(path, max = 40000) {
  const out = [];
  for (let off = 0; off < max; off += 1000) { const d = await sb(`${path}&limit=1000&offset=${off}`); out.push(...d); if (d.length < 1000) break; }
  return out;
}
const per = (a, b, k = 1e4) => (a != null && b ? Math.round((a / b) * k * 10) / 10 : null);
const crumbs0 = [{ nm: "케어온길 비즈", href: "/biz" }, { nm: "복지용구사업소 창업 참고", href: "/biz/tool" }];
async function latestPop(sido) {
  const [l] = await sb(`pop_sgg?select=ym&order=ym.desc&limit=1`).catch(() => []);
  if (!l) return { ym: null, rows: [] };
  const rows = await all(`pop_sgg?select=sido_cd,sgg_cd,p65,p80_89,p90&ym=eq.${l.ym}${sido ? `&sido_cd=eq.${sido}` : ""}&order=sido_cd.asc,sgg_cd.asc`, 5000).catch(() => []);
  return { ym: l.ym, rows };
}
const ymTxt = (ym) => (ym ? `${String(ym).slice(0, 4)}년 ${+String(ym).replace(/\D/g, "").slice(4, 6)}월` : "최근");

const GUIDE = `<div class="panel"><h2>복지용구사업소, 이렇게 운영됩니다</h2><ul>
  <li><b>시·군·구청에서 장기요양기관(복지용구 제공)으로 지정</b>을 받아야 장기요양보험으로 팔거나 빌려줄 수 있습니다. 지정 신청 처리기간은 30일입니다.</li>
  <li>매출은 등급 어르신 1인당 <b>연 160만 원 한도</b> 안에서 생깁니다. 어르신은 15%(감경 9%·6%, 기초수급 0%)만 내고 나머지는 공단에 청구합니다. 품목별 값은 보건복지부 고시로 정해집니다.</li>
  <li>전동침대·휠체어처럼 <b>의료기기</b>인 품목이 많아 의료기기 판매업·임대업 신고가 함께 필요한 경우가 많고, 대여 품목을 돌려받으면 세척·소독해야 합니다. (정확한 기준은 관할 시·군·구와 보건소에 확인 필요)</li>
  <li>방문요양·주야간보호 이용자가 주요 고객이라, 지역의 <b>재가기관 수</b>가 수요를 가늠하는 단서가 됩니다. 요양원 입소자는 복지용구 급여를 쓸 수 없습니다.</li>
  <li class="signal">본인부담금을 깎아 주거나 금품을 주고 이용자를 소개받는 것은 법으로 금지되어 있습니다. 수급자는 사업소를 스스로 고를 수 있습니다.</li></ul></div>`;
const NOTE = (ym) => `<p class="muted">자료: 국민건강보험공단 장기요양기관 정보(공공데이터포털), 행정안전부 주민등록 인구(${ymTxt(ym)} 말). '65세 이상 1만 명당 사업소'가 낮으면 고령 인구에 비해 사업소가 적고, 높으면 이미 많다는 뜻입니다. 사업소가 적은 곳이 꼭 유리한 것은 아니며(수요·이동 거리·온라인 판매 등), 판단 근거가 아닌 참고 지표입니다. 케어온길은 특정 지역이나 기관을 추천하지 않습니다.</p>`;

async function nationPage(res) {
  const [regs, tools, pop] = await Promise.all([regionNames(), all(`ltc_insts?select=sido_cd&kind=eq.tool&order=sym.asc,pttn.asc`, 10000), latestPop(null)]);
  const tc = tools.reduce((m, r) => ((m[r.sido_cd] = (m[r.sido_cd] || 0) + 1), m), {});
  const valid = new Set(regs.flatMap((s) => s.sggs.map((g) => `${s.cd}-${g.cd}`)));
  const p65 = {};
  for (const p of pop.rows) if (valid.has(`${p.sido_cd}-${p.sgg_cd}`)) p65[p.sido_cd] = (p65[p.sido_cd] || 0) + (p.p65 || 0);
  const totT = Object.values(tc).reduce((a, b) => a + b, 0), tot65 = Object.values(p65).reduce((a, b) => a + b, 0);
  const rows = regs.map((s) => ({ s, n: tc[s.cd] || 0, p: p65[s.cd] || null, d: per(tc[s.cd] || 0, p65[s.cd]) })).filter((x) => x.n || x.p).sort((a, b) => (a.d ?? 99) - (b.d ?? 99));
  const body = `<h1>복지용구사업소 창업, 지역별 경쟁 한눈에 보기</h1>
    <p>전국 장기요양 복지용구사업소는 <b>${num(totT)}곳</b>, 65세 이상 1만 명당 <b>${per(totT, tot65) ?? "–"}곳</b>입니다. 시·도를 누르시면 시·군·구별로 사업소 수, 고령 인구, 재가기관 수를 비교해 보실 수 있습니다.</p>
    <div class="panel"><h2>시·도별 (65세 이상 1만 명당 사업소 적은 순)</h2><div class="tbl"><table><tr><th>시·도</th><th class="n">사업소</th><th class="n">65세 이상</th><th class="n">1만 명당</th></tr>
      ${rows.map((x) => `<tr><td><a href="/biz/tool/${x.s.cd}">${esc(x.s.nm)}</a></td><td class="n">${num(x.n)}</td><td class="n">${num(x.p)}</td><td class="n">${x.d ?? "–"}</td></tr>`).join("")}</table></div></div>
    ${GUIDE}
    <div class="btns"><a class="btn pri" href="/biz">케어온길 비즈 (요양원·주야간보호 지역 분석)</a><a class="btn" href="/tool">복지용구 이용 안내 (보호자용)</a></div>
    ${NOTE(pop.ym)}`;
  return send(res, 200, page({ title: "복지용구사업소 창업 지역 분석 — 시·도별 사업소 수·고령 인구 대비 밀도 | 케어온길 비즈",
    desc: `전국 복지용구사업소 ${num(totT)}곳을 시·도·시·군·구별로 65세 이상 인구 대비 밀도, 재가기관 수, 최근 3년 신규 지정과 함께 비교합니다. 복지용구사업소 창업 입지 검토용 무료 참고 자료.`,
    canonical: "/biz/tool", crumbs: crumbs0, body }));
}

async function sidoPage(res, sido) {
  const regs = await regionNames(), S = regs.find((s) => s.cd === sido);
  if (!S) { res.setHeader("Location", "/biz/tool"); return res.status(302).end(); }
  const [tools, homes, pop] = await Promise.all([
    all(`ltc_insts?select=sgg_cd,designated&kind=eq.tool&sido_cd=eq.${sido}&order=sym.asc,pttn.asc`, 5000),
    all(`ltc_insts?select=sgg_cd,kind&kind=in.(${HOME.join(",")})&sido_cd=eq.${sido}&order=sym.asc,pttn.asc`, 20000),
    latestPop(sido)]);
  const since = new Date(Date.now() - 3 * 365.25 * 864e5).toISOString().slice(0, 10);
  const rows = S.sggs.map((g) => {
    const t = tools.filter((r) => r.sgg_cd === g.cd), h = homes.filter((r) => r.sgg_cd === g.cd), p = pop.rows.find((x) => x.sgg_cd === g.cd);
    const p65 = p?.p65 ?? null, p80 = p ? (p.p80_89 || 0) + (p.p90 || 0) : null;
    return { g, n: t.length, new3: t.filter((r) => r.designated && r.designated >= since).length, home: h.length, vc: h.filter((r) => r.kind === "visit_care").length, dc: h.filter((r) => r.kind === "daycare").length, p65, p80, d: per(t.length, p65), hp: t.length ? Math.round((h.length / t.length) * 10) / 10 : null };
  }).filter((x) => x.n || x.home);
  // 구가 새로 나뉜 시(예: 화성시)는 공단 자료에 옛 시 코드로 남은 기관이 있음 → 그 시를 '전체(구 미분류 포함)' 한 줄로 합쳐 보여 주고, 신호 계산에는 합친 줄만 씀
  const codes = new Set(S.sggs.map((g) => g.cd));
  const orphan = [...new Set([...tools, ...homes].map((r) => r.sgg_cd).filter((c) => c && !codes.has(c)))];
  const merged = [], note = [];
  for (const o of orphan) {
    const cand = S.sggs.filter((g) => g.cd.slice(0, 2) === o.slice(0, 2) && g.cd !== o && /\s/.test(g.nm));
    const city = Object.entries(cand.reduce((m, g) => ((m[g.nm.split(" ")[0]] = (m[g.nm.split(" ")[0]] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1])[0]?.[0];
    const kids = city ? cand.filter((g) => g.nm.startsWith(city + " ")) : [];
    const on = tools.filter((r) => r.sgg_cd === o).length;
    if (kids.length < 2) { if (on) note.push(`지역 코드 ${o}로 등록된 사업소 ${on}곳은 시·군·구를 알 수 없어 표에서 뺐습니다`); continue; }
    const kc = new Set([o, ...kids.map((g) => g.cd)]);
    const t = tools.filter((r) => kc.has(r.sgg_cd)), h = homes.filter((r) => kc.has(r.sgg_cd));
    const ps = pop.rows.filter((x) => kc.has(x.sgg_cd)), p65 = ps.reduce((a, x) => a + (x.p65 || 0), 0) || null;
    rows.forEach((x) => { if (kc.has(x.g.cd)) x.part = true; });
    merged.push({ g: { cd: kids[0].cd, nm: `${city} 전체 (구 미분류 포함)` }, n: t.length, new3: t.filter((r) => r.designated && r.designated >= since).length, home: h.length, p65, d: per(t.length, p65), hp: t.length ? Math.round((h.length / t.length) * 10) / 10 : null, city: true });
    note.push(`${esc(city)}는 구가 새로 나뉘었지만 공단 자료에 아직 옛 '${esc(city)}' 코드로 등록된 곳이 있어(사업소 ${on}곳), 구별 숫자는 실제보다 적게 보일 수 있습니다. ${esc(city)}는 '전체' 줄로 보시길 권해 드립니다`);
  }
  rows.push(...merged);
  const inSido = (r) => r.sgg_cd && (codes.has(r.sgg_cd) || orphan.includes(r.sgg_cd));
  const T = { n: tools.filter(inSido).length, home: homes.filter(inSido).length, p65: pop.rows.filter((x) => codes.has(x.sgg_cd)).reduce((a, x) => a + (x.p65 || 0), 0), new3: tools.filter((r) => inSido(r) && r.designated && r.designated >= since).length };
  const avgD = per(T.n, T.p65), avgHp = T.n ? Math.round((T.home / T.n) * 10) / 10 : null;
  const big = rows.filter((x) => !x.part && (x.p65 || 0) >= 10000 && x.d != null);
  const k3 = Math.min(3, Math.floor(big.length / 2));
  const low = [...big].sort((a, b) => a.d - b.d).slice(0, k3), high = [...big].sort((a, b) => b.d - a.d).slice(0, k3);
  rows.sort((a, b) => (a.d ?? 999) - (b.d ?? 999));
  const nm = (x) => esc(x.g.nm);
  const body = `<h1>${esc(S.nm)} 복지용구사업소 창업 참고 — 시·군·구별 비교</h1>
    <div class="stats">
      <div class="stat"><b>${num(T.n)}곳</b><span>복지용구사업소</span></div>
      <div class="stat"><b>${avgD ?? "–"}곳</b><span>65세 이상 1만 명당</span></div>
      <div class="stat"><b>${num(T.home)}곳</b><span>재가기관 (방문요양·주야간보호 등)</span></div>
      <div class="stat"><b>${num(T.new3)}곳</b><span>최근 3년 새로 지정된 사업소</span></div></div>
    ${low.length ? `<div class="panel"><h2>참고 신호</h2><p>65세 이상 인구 1만 명 이상인 시·군·구 가운데, 고령 인구에 비해 사업소가 <b>적은 곳</b>은 ${low.map((x) => `${nm(x)}(${x.d}곳)`).join(", ")}, <b>많은 곳</b>은 ${high.map((x) => `${nm(x)}(${x.d}곳)`).join(", ")}입니다. 시·도 평균은 ${avgD}곳입니다.</p>
      <p class="muted">사업소가 적은 곳은 경쟁이 덜할 수 있지만, 이웃 시·군·구 사업소가 배송·대여로 이미 맡고 있을 수 있습니다. '재가기관 ÷ 사업소'가 높을수록 사업소 하나가 맡을 수 있는 재가 이용자가 많다는 뜻으로 볼 수 있습니다 (시·도 평균 ${avgHp ?? "–"}).</p></div>` : ""}
    <div class="panel"><h2>시·군·구별 (65세 이상 1만 명당 사업소 적은 순)</h2><div class="tbl"><table>
      <tr><th>시·군·구</th><th class="n">사업소</th><th class="n">신규(3년)</th><th class="n">65세 이상</th><th class="n">1만 명당</th><th class="n">재가기관</th><th class="n">재가÷사업소</th></tr>
      ${rows.map((x) => `<tr${x.city ? ' style="background:#fbf3e6"' : ""}><td>${nm(x)}${x.part ? " <span class=\"muted\">※</span>" : ""} ${x.city ? "" : `<a class="muted" href="/tool/${sido}/${x.g.cd}" title="사업소 목록">목록</a>`}</td><td class="n">${num(x.n)}</td><td class="n">${num(x.new3)}</td><td class="n">${num(x.p65)}</td><td class="n">${x.d ?? "–"}</td><td class="n">${num(x.home)}</td><td class="n">${x.hp ?? "–"}</td></tr>`).join("")}
      <tr><th>${esc(S.nm)} 전체</th><th class="n">${num(T.n)}</th><th class="n">${num(T.new3)}</th><th class="n">${num(T.p65)}</th><th class="n">${avgD ?? "–"}</th><th class="n">${num(T.home)}</th><th class="n">${avgHp ?? "–"}</th></tr></table></div>
      ${note.length ? `<p class="signal">※ ${note.join(". ")}.</p>` : ""}
      <p class="muted">재가기관 = 방문요양·주야간보호·방문목욕·방문간호·단기보호 기관 수. '목록'을 누르시면 그 지역 복지용구사업소의 이름·주소·전화를 보실 수 있습니다.</p></div>
    ${GUIDE}
    <div class="panel"><h2>다른 시·도</h2><p>${regs.filter((s) => s.cd !== sido).map((s) => `<a href="/biz/tool/${s.cd}">${esc(s.nm)}</a>`).join(" · ")}</p></div>
    <div class="btns"><a class="btn pri" href="/biz?sido=${sido}">${esc(S.nm)} 요양원·주야간보호 지역 요약</a><a class="btn" href="/biz/tool">전국 비교</a></div>
    ${NOTE(pop.ym)}`;
  return send(res, 200, page({ title: `${S.nm} 복지용구사업소 창업 지역 분석 — 시·군·구별 사업소 수·고령 인구 대비 | 케어온길 비즈`,
    desc: `${S.nm} 복지용구사업소 ${num(T.n)}곳의 시·군·구별 분포. 65세 이상 1만 명당 사업소 수, 재가기관 수, 최근 3년 신규 지정을 비교한 창업 입지 참고 자료.`,
    canonical: `/biz/tool/${sido}`, crumbs: [...crumbs0, { nm: S.nm, href: `/biz/tool/${sido}` }], body }));
}

export default async function handler(req, res) {
  const sido = String(req.query?.sido || "");
  try { return /^\d{2}$/.test(sido) ? await sidoPage(res, sido) : await nationPage(res); }
  catch (e) { res.setHeader("Cache-Control", "no-store"); return res.status(500).send("일시적인 오류입니다. 잠시 뒤 다시 열어 주세요."); }
}

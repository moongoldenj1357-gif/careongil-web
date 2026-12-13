// 케어온길 비즈 — 평가 진단 리포트 (기관 1곳)
// buildEval(order) → 보고서 내용(JSON). report.html(evalview.js)이 그려서 보여 줌.
//  주문의 inputs.inst = { sym, pttn } (기관)
//  자료: ltc_insts, ltc_evals(공단 평가 결과·영역별 점수), eval_peer_v(평가 + 시도·시군구, SQL로 만든 보기)
import { sb, sbAll } from "./db.js";
import { GUIDE } from "./evalguide.js";

export const KIND_NM_ALL = { home: "요양원", daycare: "주야간보호", short: "단기보호", visit_care: "방문요양", visit_bath: "방문목욕", visit_nurse: "방문간호", tool: "복지용구", unit: "치매전담실", other: "기타" };
const GRADE_CUT = [["A", 90], ["B", 80], ["C", 70], ["D", 60]]; // 절대평가 기준 (행정처분 등이 있으면 낮아질 수 있음)

// 영역 배점 (「장기요양기관 평가방법 등에 관한 고시」 별표1, 2025년 시설급여)
const PTS = {
  "home:fac:2025": { 기관운영: 28, 수급자존중: 24, 서비스제공: 25, 서비스결과: 23 },
  "home:gh:2025": { 기관운영: 30, 수급자존중: 22, 서비스제공: 29, 서비스결과: 19 },
};
// 지표 점검표 (노인요양시설 · 2025년 시설급여)
const CHECK = {
  "home:fac:2025": {
    기관운영: [["1", "운영규정", 1], ["2", "사업계획 및 평가", 2], ["3", "운영위원회", 3], ["4", "직원교육", 2], ["5", "직원건강관리", 4], ["6", "직원권익향상", 3], ["7", "직원인권보호", 2], ["8", "질향상노력", 1], ["9", "안전하고 쾌적한 환경조성", 3], ["10", "낙상예방 환경조성", 3], ["11", "재난상황대응", 2], ["12", "시설안전", 2]],
    수급자존중: [["13", "수급자(보호자) 참여강화", 3], ["14", "가족 및 지역사회 교류", 2], ["15", "수급자의 권리", 3], ["16", "개별욕구존중", 2], ["17", "야간보호", 2], ["18", "정보제공", 1], ["19", "노인인권보호", 3], ["20", "생애말기돌봄", 2], ["21", "응급상황 대응체계", 2], ["22", "감염관리", 2], ["23", "수급자 건강관리", 2]],
    서비스제공: [["24", "통합적사정", 2], ["25", "급여제공계획수립 및 제공", 2], ["26", "구강관리", 2], ["27", "목욕 서비스", 2], ["28", "배설관리", 2], ["29", "욕창예방 및 관리", 4], ["30", "투약 및 약품관리", 3], ["31", "신체기능 프로그램", 2], ["32", "인지기능 프로그램", 2], ["33", "여가활동 프로그램", 2], ["34", "기능회복훈련 계획", 2]],
    서비스결과: [["35", "기능회복훈련", 3], ["36", "관절구축 예방", 1], ["37", "급여제공결과평가", 2], ["38", "사례관리", 2], ["39", "간호 및 의료서비스", 2], ["40", "체중관리", 2], ["41", "백신 접종률", 1], ["42", "욕창 회복관리", 2], ["43", "장기근속 현황", 1], ["44", "식사(간식) 제공결과", 4], ["45", "서비스 만족도조사(유선)", 3]],
  },
};

// 재가급여 2026년 새 평가지표 (공단 「2026년 장기요양기관 재가급여 평가매뉴얼」 2025.12) — [번호, 지표명, 배점, 신설]
//  재가 평가는 2026년부터 영역 5개 → 3~4개, 지표 224개 → 136개(6종 합계)로 바뀜.
const NEXT = {
  visit_care: { 기관운영: [["1", "운영규정", 2], ["2", "직원 상담관리", 4, 1], ["3", "경력직", 1], ["4", "보수교육", 4], ["5", "직원교육", 5], ["6", "직원인권보호", 4], ["7", "직원권익향상", 4], ["8", "질향상노력", 1]],
    수급자존중: [["9", "건강검진", 5], ["10", "급여제공안내", 3], ["11", "방문상담관리", 4], ["12", "시간준수", 2], ["13", "정보제공", 1], ["14", "노인인권보호", 5]],
    서비스제공: [["15", "욕구사정", 2], ["16", "위험도 평가", 6], ["17", "급여제공계획 수립 및 제공", 6], ["18", "급여제공계획 변경", 7], ["19", "직원변경", 6], ["20", "응급상황 대응", 5, 1], ["21", "수급자 낙상예방", 5, 1], ["22", "수급자 인지돌봄", 2, 1]],
    서비스결과: [["23", "사례관리", 5], ["24", "급여제공 결과평가", 8], ["25", "등급현황", 1], ["26", "제도안내(연명의료결정)", 2, 1]] },
  visit_bath: { 기관운영: [["1", "운영규정", 2], ["2", "직원 상담관리", 5, 1], ["3", "경력직", 1], ["4", "보수교육", 5], ["5", "직원교육", 6], ["6", "직원인권보호", 4], ["7", "직원권익향상", 6], ["8", "목욕장비", 4], ["9", "질향상노력", 1]],
    서비스제공: [["10", "건강검진", 5], ["11", "급여제공안내", 3], ["12", "수급자 상담관리", 5], ["13", "시간준수", 2], ["14", "정보제공", 1], ["15", "노인인권보호", 6], ["16", "욕구사정", 2], ["17", "위험도 평가", 3]],
    서비스만족도: [["18", "급여제공계획 수립 및 제공", 5], ["19", "직원변경", 4], ["20", "목욕 급여제공", 3, 1], ["21", "응급상황 대응", 8, 1], ["22", "수급자 낙상예방", 5, 1], ["23", "수급자 인지돌봄", 4, 1], ["24", "성폭력 예방", 6, 1], ["25", "제도안내(연명의료결정)", 4, 1]] },
  visit_nurse: { 기관운영: [["1", "운영규정", 4], ["2", "경력직", 1], ["3", "직원교육", 5], ["4", "직원인권보호", 10], ["5", "직원권익향상", 8], ["6", "기구(소독)관리", 7], ["7", "비품구비", 6], ["8", "질향상노력", 2]],
    서비스제공: [["9", "건강검진", 5], ["10", "급여제공안내", 3], ["11", "수급자 상담관리", 6], ["12", "시간준수", 6], ["13", "정보제공", 6], ["14", "노인인권보호", 6]],
    서비스만족도: [["15", "위험도 평가", 3], ["16", "급여제공계획 수립 및 제공", 7], ["17", "직원변경", 5], ["18", "맞춤형 건강관리 안내", 5, 1], ["19", "제도안내(연명의료결정)", 5, 1]] },
  daycare: { 기관운영: [["1", "운영규정", 1], ["2", "사업계획", 1], ["3", "인력기준", 1], ["4", "경력직", 1], ["5", "보수교육", 1, 1], ["6", "직원교육", 2], ["7", "직원인권보호", 2], ["8", "직원권익향상", 4], ["9", "안전하고 쾌적한 환경조성", 2], ["10", "낙상예방 환경조성", 4], ["11", "재난상황대응", 2], ["12", "응급상황대응", 3], ["13", "시설안전", 2], ["14", "질향상 노력", 1]],
    수급자존중: [["15", "건강검진", 3], ["16", "감염관리", 4], ["17", "소통노력", 4], ["18", "정보제공", 1], ["19", "노인인권보호", 6]],
    서비스제공: [["20", "욕구사정", 2], ["21", "위험도평가", 6], ["22", "급여제공계획 수립 및 제공", 4], ["23", "투약 및 약품관리", 2], ["24", "신체기능 프로그램", 4], ["25", "인지기능 프로그램", 4], ["26", "사회적응 프로그램", 4], ["27", "기능회복훈련", 3, 1], ["28", "이동서비스수칙", 4]],
    서비스결과: [["29", "사례관리", 4], ["30", "외부기관연계", 1], ["31", "등급현황", 1], ["32", "백신접종률", 1, 1], ["33", "식사(간식) 제공결과", 4], ["34", "급여제공 결과평가", 7], ["35", "제도안내(연명의료결정)", 1, 1], ["36", "급여만족도", 3, 1]] },
};
NEXT.short = { 기관운영: [["1", "인력기준", 2], ["2", "경력직", 1], ["3", "직원교육", 5], ["4", "직원인권보호", 4], ["5", "직원권익향상", 4], ["6", "안전하고 쾌적한 환경조성", 6], ["7", "낙상예방 환경조성", 6], ["8", "재난상황대응", 5], ["9", "응급상황대응", 6], ["10", "시설안전", 4]],
  서비스제공: [["11", "건강검진", 5], ["12", "감염관리", 7], ["13", "정보제공", 4], ["14", "노인인권보호", 6]],
  서비스만족도: [["15", "통합적사정", 8], ["16", "급여제공계획 수립 및 제공", 6], ["17", "투약 및 약품관리", 7], ["18", "기능향상 프로그램", 5], ["19", "식사(간식) 제공결과", 6], ["20", "급여제공기록지 제공", 3]] };
NEXT.tool = { 기관운영: [["1", "제품관리 및 안내", 15], ["2", "소독관리", 5], ["3", "제품 수리·보수관리", 16]],
  서비스제공: [["4", "계약", 10], ["5", "정기방문점검", 20], ["6", "정보제공", 9], ["7", "설치 및 제품설명", 10], ["8", "노인인권보호", 5]],
  서비스만족도: [["9", "활용도", 5], ["10", "수급자 요구 대응", 5, 1]] };
const OLD_AREAS = ["환경및안전", "수급자권리보장", "급여제공과정", "급여제공결과"]; // 예전(2023·2024년) 재가 영역 이름

const r1 = (x) => (x == null || !isFinite(x) ? null : Math.round(x * 10) / 10);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
const quant = (a, q) => { const s = [...a].sort((x, y) => x - y); if (!s.length) return null; const i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo); };
const yr = (d) => String(d || "").slice(0, 4);
const cls = (kind, size) => (kind === "home" ? (/10인\s*미만/.test(size || "") ? "gh" : "fac") : "all");

// 연립방정식 (가우스 소거) — 영역 점수로 총점을 가장 잘 맞추는 가중치 구하기
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-9) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
function fitWeights(rows, keys) {
  const X = rows.filter((r) => keys.every((k) => isFinite(+r.areas?.[k])) && isFinite(+r.score));
  if (X.length < keys.length * 8) return null;
  const n = keys.length + 1, A = Array.from({ length: n }, () => Array(n).fill(0)), b = Array(n).fill(0);
  for (const r of X) { const v = [...keys.map((k) => +r.areas[k] / 100), 1]; for (let i = 0; i < n; i++) { b[i] += v[i] * r.score; for (let j = 0; j < n; j++) A[i][j] += v[i] * v[j]; } }
  const w = solve(A, b); if (!w) return null;
  const ws = w.slice(0, -1), sum = ws.reduce((s, x) => s + x, 0);
  if (ws.some((x) => x <= 0 || x > 60) || sum < 85 || sum > 115) return null;
  return Object.fromEntries(keys.map((k, i) => [k, Math.round(ws[i] * 10) / 10])); // 영역별 '배점'에 해당 (합 ≈ 100)
}

function groupStat(list, keys) {
  if (!list.length) return null;
  const a = {}; for (const k of keys) { const v = list.map((r) => +r.areas?.[k]).filter(isFinite); a[k] = r1(mean(v)); }
  return { n: list.length, score: r1(mean(list.map((r) => +r.score).filter(isFinite))), areas: a };
}

// 실전판 가이드: 요양원은 2025년 시설급여(규모별), 재가는 2026년 재가급여 매뉴얼
function guideOf(kind, cls) {
  const key = kind === "home" ? (cls === "gh" ? "home_gh" : "home_fac") : kind;
  const g = GUIDE[key]; if (!g) return null;
  return { key, ...g };
}

// 비교 대상 고르기 (기본판 리포트와 무료 미리보기가 같은 기준을 씀)
async function peerSetOf(r, me, keys) {
  // 비교 대상: 같은 종류 · 같은 회차(수시평가면 가장 최근 정기평가 회차)
  let round = me.round;
  if (me.etype && me.etype !== "정기") {
    const [lr] = await sb(`ltc_evals?select=round&kind=eq.${r.kind}&etype=eq.정기&eval_date=lte.${me.eval_date}&order=eval_date.desc&limit=1`).catch(() => []);
    if (lr) round = lr.round;
  }
  const peersOf = (rd) => sbAll(`eval_peer_v?select=sym,size,grade,score,areas,sido_cd,sgg_cd,eval_date&kind=eq.${r.kind}&round=eq.${encodeURIComponent(rd)}&order=sym.asc`, 40000);
  let raw = await peersOf(round);
  // 회차 이름이 깨졌거나 대상이 너무 적으면 같은 해 정기평가 회차로 비교
  const std = `${yr(me.eval_date)}년 정기평가`;
  if (raw.length < 30 && round !== std) { const alt = await peersOf(std).catch(() => []); if (alt.length > raw.length) { raw = alt; round = std; } }
  const by = new Map(); for (const x of raw) { if (!x.areas || !keys.every((k) => k in x.areas)) continue; const p = by.get(x.sym); if (!p || String(x.eval_date) > String(p.eval_date)) by.set(x.sym, x); }
  const all = [...by.values()].filter((x) => x.sym !== r.sym);
  const myCls = cls(r.kind, me.size);
  const sameCls = all.filter((x) => cls(r.kind, x.size) === myCls);
  const sameSize = me.size ? all.filter((x) => x.size === me.size) : sameCls;
  const peers = sameSize.length >= 30 ? sameSize : sameCls; // 같은 규모가 너무 적으면 같은 유형 전체
  const peerNm = peers === sameSize && me.size ? `같은 규모(${me.size})` : "같은 유형";
  return { round, peers, peerNm, myCls, sameCls };
}

// 무료 미리보기: 같은 규모 전국 순위 · 다음 등급까지 · 실전판 지표 수 (/api/search?mode=evalpeek)
export async function evalPeek(sym, pttn) {
  const [r] = await sb(`ltc_insts?select=sym,pttn,name,kind,sido_cd,sgg_cd,capacity&sym=eq.${sym}&pttn=eq.${pttn}&limit=1`);
  if (!r) return null;
  const hist = await sb(`ltc_evals?select=round,etype,eval_date,grade,score,size,areas&sym=eq.${r.sym}&kind=eq.${r.kind}&order=eval_date.desc`);
  const me = hist.find((e) => e.areas && Object.keys(e.areas).length);
  const size = me?.size || hist[0]?.size || null;
  const cls2 = r.kind === "home" ? (/10인\s*미만/.test(size || "") || (!size && r.capacity != null && r.capacity < 10) ? "gh" : "fac") : "all";
  const g = guideOf(r.kind, cls2);
  const guide = g ? { label: g.label, year: g.year, items: g.items.length, crit: g.items.reduce((a, x) => a + x.crit.length, 0), news: g.items.filter((x) => x.new).map((x) => x.nm),
    qa: g.items.reduce((a, x) => a + (x.qa || []).length, 0) + (g.qa_common || []).length } : null;
  if (!me) return { kind: r.kind, guide, me: null };
  const { round, peers, peerNm } = await peerSetOf(r, me, Object.keys(me.areas));
  const vals = peers.map((x) => +x.score).filter(isFinite), v = +me.score, hi = vals.filter((x) => x > v).length;
  const grades = { A: 0, B: 0, C: 0, D: 0, E: 0 }; for (const x of peers) if (x.grade in grades) grades[x.grade]++;
  return { kind: r.kind, guide, me: { round: me.round, grade: me.grade, score: me.score, size: me.size },
    peerRound: round, peerNm, rank: hi + 1, of: vals.length + 1, top: r1(((hi + 1) / (vals.length + 1)) * 100), gradeA: r1((grades.A / Math.max(1, peers.length)) * 100) };
}

export async function buildEval(o) {
  const inst = o.inputs?.inst || {};
  if (!/^\d{5,15}$/.test(inst.sym || "")) throw new Error("기관 정보가 없습니다");
  const [r] = await sb(`ltc_insts?select=sym,pttn,name,kind,sido_cd,sgg_cd,capacity,designated&sym=eq.${inst.sym}${inst.pttn ? `&pttn=eq.${inst.pttn}` : ""}${/^[a-z_]+$/.test(inst.kind || "") ? `&kind=eq.${inst.kind}` : ""}&limit=1`);
  if (!r) throw new Error("기관을 찾지 못했습니다");
  const [reg] = await sb(`sgg_names?select=sido_nm,sgg_nm&sido_cd=eq.${r.sido_cd}&sgg_cd=eq.${r.sgg_cd}&limit=1`).catch(() => [{}]);
  const hist = await sb(`ltc_evals?select=round,etype,eval_date,grade,score,size,areas&sym=eq.${r.sym}&kind=eq.${r.kind}&order=eval_date.desc`);
  const me = hist.find((e) => e.areas && Object.keys(e.areas).length);
  const instOut = { name: o.mask || r.name, kind: r.kind, kind_nm: KIND_NM_ALL[r.kind] || r.kind, capacity: r.capacity, designated: r.designated, sido_nm: reg?.sido_nm || "", sgg_nm: reg?.sgg_nm || "" };
  // 실전판: 평가 결과가 없어도(신규 기관) 발행. 비교 분석 없이 자가진단·지표별 가이드·연간 달력
  if (o.product === "evalpro") {
    const size = me?.size || hist[0]?.size || null;
    const cls2 = r.kind === "home" ? (/10인\s*미만/.test(size || "") || (!size && r.capacity != null && r.capacity < 10) ? "gh" : "fac") : "all";
    const guide = guideOf(r.kind, cls2);
    if (!guide) throw new Error("이 급여 종류는 실전판 지표 자료가 아직 없습니다");
    const last = hist[0] || null;
    return { v: 1, product: "evalpro", product_nm: "평가 진단 실전판", no: o.no, made_at: new Date().toISOString(), inst: instOut,
      me: last ? { round: last.round, eval_date: last.eval_date, grade: last.grade, score: last.score, size: last.size, areas: last.areas || null } : null,
      hist: hist.map((e) => ({ round: e.round, eval_date: e.eval_date, grade: e.grade, score: e.score })), guide };
  }
  if (!me) throw new Error("영역별 점수가 있는 평가 결과가 없는 기관입니다");
  const keys = Object.keys(me.areas);

  const { round, peers, peerNm, myCls, sameCls } = await peerSetOf(r, me, keys);

  // 가중치(영역 배점)
  const pk = `${r.kind}:${myCls}:${yr(me.eval_date) >= "2025" ? "2025" : "old"}`;
  const pts = PTS[pk] && keys.every((k) => PTS[pk][k]) ? { w: PTS[pk], src: "고시" } : (() => { const w = fitWeights(sameCls, keys); return w ? { w, src: "추정" } : { w: Object.fromEntries(keys.map((k) => [k, r1(100 / keys.length)])), src: "균등" }; })();

  // 비교 묶음
  const groups = {
    nat: groupStat(peers, keys),
    sido: groupStat(peers.filter((x) => x.sido_cd === r.sido_cd), keys),
    sgg: groupStat(peers.filter((x) => x.sido_cd === r.sido_cd && x.sgg_cd === r.sgg_cd), keys),
    natA: groupStat(peers.filter((x) => x.grade === "A"), keys),
  };
  if (groups.sgg && groups.sgg.n < 3) groups.sgg = null;
  if (groups.sido && groups.sido.n < 5) groups.sido = null;

  // 순위 (높은 쪽부터, 비교 대상 + 우리 기관)
  const rank = (vals, v) => ({ rank: vals.filter((x) => x > v).length + 1, of: vals.length + 1, top: r1(((vals.filter((x) => x > v).length + 1) / (vals.length + 1)) * 100) });
  const areas = keys.map((k) => {
    const v = +me.areas[k];
    return { k, v, pts: pts.w[k], lost: r1((pts.w[k] * (100 - v)) / 100), nat: groups.nat?.areas[k], sido: groups.sido?.areas[k], sgg: groups.sgg?.areas[k], natA: groups.natA?.areas[k],
      ...rank(peers.map((x) => +x.areas[k]).filter(isFinite), v) };
  });
  const scoreRank = rank(peers.map((x) => +x.score).filter(isFinite), +me.score);
  const grades = { A: 0, B: 0, C: 0, D: 0, E: 0 }; for (const x of peers) if (x.grade in grades) grades[x.grade]++;

  // 목표: 다음 등급 기준점, 이미 A면 같은 비교 대상 상위 20% 점수
  const score = +me.score;
  let goal;
  const next = [...GRADE_CUT].reverse().find(([, c]) => c > score);
  if (next && me.grade !== "A") goal = { type: "grade", label: `${next[0]}등급`, cut: next[1] };
  else { const top20 = quant(peers.map((x) => +x.score).filter(isFinite), 0.8); goal = top20 && top20 > score ? { type: "top20", label: "상위 20%", cut: r1(top20) } : { type: "keep", label: "현재 수준 유지", cut: null }; }
  if (goal.cut != null) {
    goal.gap = r1(goal.cut - score);
    goal.each = areas.map((a) => { const need = r1((goal.gap / a.pts) * 100), room = r1(100 - a.v); return { k: a.k, need, room, ok: need <= room }; });
    const ok = goal.each.filter((x) => x.ok).sort((a, b) => (b.room - b.need) - (a.room - a.need));
    goal.best = ok[0]?.k || null;
  }
  // 약한 영역: (A등급 평균 − 우리) 차이가 가장 큰 영역, 없으면 잃은 점수가 가장 큰 영역
  const weak = [...areas].sort((a, b) => ((b.natA ?? b.nat ?? 100) - b.v) - ((a.natA ?? a.nat ?? 100) - a.v))[0];
  const chk = CHECK[pk] ? Object.fromEntries(keys.map((k) => [k, CHECK[pk][k] || []])) : null;
  // 재가: 직전 평가가 옛 기준(5개 영역)이면 다음 평가(2026년 새 기준) 지표를 함께 줌
  const homeKinds = ["home", "unit"];
  const oldScheme = !homeKinds.includes(r.kind) && keys.some((k) => OLD_AREAS.includes(k));
  const nextEval = !homeKinds.includes(r.kind) && oldScheme
    ? (NEXT[r.kind] ? { year: 2026, areas: Object.entries(NEXT[r.kind]).map(([k, items]) => ({ k, pts: items.reduce((a, x) => a + x[2], 0), items })) } : { year: 2026, pending: true })
    : null;

  return {
    v: 1, product: "eval", product_nm: "평가 진단 리포트", no: o.no, made_at: new Date().toISOString(),
    inst: instOut,
    me: { round: me.round, etype: me.etype, eval_date: me.eval_date, grade: me.grade, score, size: me.size },
    peerRound: round, peerNm, cls: myCls, pts: pts.src, areas, scoreRank, grades, groups, goal, weak: weak?.k || null, check: chk, next: nextEval,
    hist: hist.map((e) => ({ round: e.round, eval_date: e.eval_date, grade: e.grade, score: e.score })),
  };
}

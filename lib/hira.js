// 건강보험심사평가원(HIRA) API — 요양병원 (공공데이터포털 키 DATA_GO_KR_KEY 그대로 사용)
//  병원정보서비스(기본 목록), 의료기관별상세정보서비스(병상·진료과목·간호등급 등), 병원평가정보서비스(적정성 평가)
const KEY = process.env.DATA_GO_KR_KEY ?? "";
const BASE = "https://apis.data.go.kr/B551182";
const scrub = (t) => (KEY ? String(t).split(KEY).join("***").split(encodeURIComponent(KEY)).join("***") : String(t));

// 응답 원문 → { code, msg, total, items }
export function parseH(t) {
  t = String(t || "");
  if (t.trim().startsWith("{")) {
    const j = JSON.parse(t), h = j?.response?.header || {}, b = j?.response?.body || {};
    let it = b.items?.item ?? b.items ?? [];
    if (!Array.isArray(it)) it = it && typeof it === "object" ? [it] : [];
    return { code: String(h.resultCode ?? ""), msg: h.resultMsg ?? "", total: Number(b.totalCount ?? it.length), items: it };
  }
  const items = [...t.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, x]) => Object.fromEntries([...x.matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)].map(([, k, v]) => [k, v.replace(/&amp;/g, "&").trim()])));
  return { code: t.match(/<resultCode>([^<]*)/)?.[1] ?? t.match(/<returnReasonCode>([^<]*)/)?.[1] ?? "", msg: t.match(/<resultMsg>([^<]*)/)?.[1] ?? t.match(/<returnAuthMsg>([^<]*)/)?.[1] ?? t.match(/<errMsg>([^<]*)/)?.[1] ?? "",
    total: Number(t.match(/<totalCount>(\d+)/)?.[1] ?? items.length), items };
}
export async function hcall(path, params) {
  const u = new URL(`${BASE}/${path}`);
  u.searchParams.set("serviceKey", KEY);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") u.searchParams.set(k, String(v));
  const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
  const t = await r.text();
  try { return { http: r.status, ...parseH(t) }; } catch { return { http: r.status, code: "?", msg: scrub(t).slice(0, 200), total: 0, items: [] }; }
}

// 확인용: 각 API를 한 번씩 불러 실제 응답 항목 이름을 봄 (키는 결과에 나오지 않음)
export async function probe() {
  const out = {};
  const one = async (name, path, params) => {
    try { const r = await hcall(path, { numOfRows: 3, pageNo: 1, _type: "json", ...params }); out[name] = { 주소: path, http: r.http, 결과코드: r.code, 메시지: r.msg, 총건수: r.total, 첫항목: r.items[0] ?? null, 항목수: r.items.length }; return r; }
    catch (e) { out[name] = { 주소: path, 오류: scrub(e.message).slice(0, 200) }; return null; }
  };
  let b = await one("기본목록v2", "hospInfoServicev2/getHospBasisList", { clCd: 28 });
  if (!b?.items?.length) b = await one("기본목록v1", "hospInfoService1/getHospBasisList1", { clCd: 28 });
  const yk = b?.items?.[0]?.ykiho;
  if (!yk) return out;
  for (const v of ["2.8", "2.7"]) {
    const ops = ["getEqpInfo", "getDgsbjtInfo", "getNursigGrdInfo", "getDtlInfo", "getSpclDiagInfo", "getTrnsprtInfo"];
    let any = false;
    for (const op of ops) { const r = await one(`상세_${op}${v}`, `MadmDtlInfoService${v}/${op}${v}`, { ykiho: yk }); if (r && r.http === 200 && r.code === "00") any = true; }
    if (any) break;
  }
  for (const p of ["hospAsmInfoService1/getHospAsmInfo1", "hospAsmInfoService/getHospAsmInfo"]) {
    const r = await one(`평가_${p.split("/")[1]}`, p, { ykiho: yk });
    if (r && r.code === "00") break;
  }
  return out;
}

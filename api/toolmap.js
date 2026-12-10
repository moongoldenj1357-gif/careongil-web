// 복지용구 창업 지도 자료: 시·도 하나의 LH 영구임대 단지 + 복지용구사업소 좌표
//  GET /api/toolmap?sido=41 → { perm:[{n,u,t,a,b,lat,lng}], tools:[{n,a,tel,d,lat,lng}], noGeo }
import { sbAll } from "../lib/db.js";
import { limited } from "../lib/ratelimit.js";

export default async function handler(req, res) {
  const sido = String(req.query?.sido || "");
  if (!/^\d{2}$/.test(sido)) return res.status(400).json({ 오류: "시·도를 골라 주세요" });
  if (await limited(req, res, "toolmap", 60)) return;
  try {
    const [perm, tools] = await Promise.all([
      sbAll(`lh_perm?select=name,units,types,addr,built,lat,lng&sido_cd=eq.${sido}&order=code.asc`),
      sbAll(`ltc_insts?select=name,addr,tel,designated,lat,lng&kind=eq.tool&sido_cd=eq.${sido}&order=sym.asc,pttn.asc`),
    ]);
    const r5 = (v) => (v == null ? null : Math.round(v * 1e5) / 1e5);
    res.setHeader("Cache-Control", "public, s-maxage=43200, stale-while-revalidate=86400");
    return res.status(200).json({
      perm: perm.filter((p) => p.lat != null).map((p) => ({ n: p.name, u: p.units, t: p.types, a: p.addr, b: p.built, lat: r5(p.lat), lng: r5(p.lng) })),
      tools: tools.filter((t) => t.lat != null).map((t) => ({ n: t.name, a: t.addr, tel: t.tel, d: t.designated, lat: r5(t.lat), lng: r5(t.lng) })),
      noGeo: { perm: perm.filter((p) => p.lat == null).length, tools: tools.filter((t) => t.lat == null).length },
    });
  } catch (e) {
    return res.status(500).json({ 오류: "지도 자료를 불러오지 못했습니다" });
  }
}

// 지역별 현황 페이지 사이트맵 (/sitemap-area.xml → 이 함수, vercel.json rewrites)
//  기관이 1곳 이상 있는 시·군·구 × 기관 종류만 넣음. 하루 캐시.
import { SB_URL, SB_KEY, sbAll } from "../lib/db.js";
import { regionNames, kindCounts } from "./area.js";
import { toolCounts } from "./tool.js";

export const config = { maxDuration: 60 };
const SITE = "https://www.careongil.kr";

export default async function handler(req, res) {
  if (!SB_URL || !SB_KEY) return res.status(500).send("설정 전");
  try {
    const [regions, cnt, tcnt] = await Promise.all([regionNames(), kindCounts(null), toolCounts(null).catch(() => new Map())]);
    const today = new Date().toISOString().slice(0, 10);
    const urls = [`${SITE}/area`];
    for (const s of regions) {
      urls.push(`${SITE}/area/${s.cd}`);
      for (const g of s.sggs) {
        const c = cnt.get(`${s.cd}-${g.cd}`) || {};
        for (const k of Object.keys(c)) if (c[k] > 0) urls.push(`${SITE}/area/${s.cd}/${g.cd}/${k}`);
      }
    }
    // 복지용구 안내·사업소 페이지
    urls.push(`${SITE}/tool`);
    for (const s of regions) {
      const gs = s.sggs.filter((g) => tcnt.get(`${s.cd}-${g.cd}`));
      if (!gs.length) continue;
      urls.push(`${SITE}/tool/${s.cd}`);
      for (const g of gs) urls.push(`${SITE}/tool/${s.cd}/${g.cd}`);
    }
    // 요양병원 안내·병원별 페이지 (3주 넘게 목록에 안 보인 병원은 뺌)
    urls.push(`${SITE}/hosp`);
    const since = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10);
    const hs = await sbAll(`ltc_hosps?select=ykiho&or=(list_seen.is.null,list_seen.gte.${since})&order=ykiho.asc`, 10000).catch(() => []);
    for (const h of hs) urls.push(`${SITE}/hosp/${encodeURIComponent(String(h.ykiho).replace(/=+$/, ""))}`);
    // 복지용구사업소 창업 참고 (비즈)
    urls.push(`${SITE}/biz/tool`);
    for (const s of regions) urls.push(`${SITE}/biz/tool/${s.cd}`);
    // 실버타운·양로원 시·도별·시설별 페이지
    urls.push(`${SITE}/silver/guide`);
    for (const c of ["11", "26", "27", "28", "30", "31", "36", "41", "43", "44", "47", "48", "50", "51", "52", "12"]) urls.push(`${SITE}/silver/area/${c}`);
    const sv = await sbAll(`silver_facilities?select=id&order=id.asc`, 10000).catch(() => []);
    for (const x of sv) urls.push(`${SITE}/silver/${x.id}`);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq></url>`).join("\n")}\n</urlset>\n`;
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
    return res.status(200).send(xml);
  } catch (e) {
    return res.status(500).send("잠시 후 다시 시도해 주세요");
  }
}

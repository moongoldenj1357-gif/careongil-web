// 케어온길 방문자 수 세기 (/visit.js가 화면마다 한 번 호출)
// 저장하는 것: 날짜별 화면 묶음·유입 경로별 숫자만. 같은 날 같은 사람인지 구분하는 값은
// IP·브라우저 정보·날짜를 섞어 되돌릴 수 없게 바꾼 해시이며 이틀 뒤 지웁니다.
import { createHash } from "node:crypto";
import { sb, SB_URL, SB_KEY } from "../lib/db.js";

const BOT = /bot|crawl|spider|slurp|yeti|daumoa|bingpreview|facebookexternalhit|kakaotalk-scrap|headless|lighthouse|python|curl|wget|axios|node-fetch|go-http|java\/|preview/i;

export function grpOf(p) {
  p = String(p || "/").toLowerCase();
  if (p === "/" || p === "/index" || p === "/index.html") return "home";
  for (const [re, g] of [[/^\/inst\//, "inst"], [/^\/area/, "area"], [/^\/silver/, "silver"], [/^\/hosp/, "hosp"], [/^\/biz/, "biz"], [/^\/tool/, "tool"], [/^\/grade/, "grade"], [/^\/feedback/, "feedback"]]) if (re.test(p)) return g;
  return "etc";
}
export function refOf(r) {
  let h = "";
  try { h = r ? new URL(r).hostname.toLowerCase() : ""; } catch { h = ""; }
  if (!h) return "direct";
  if (/careongil\.kr$/.test(h)) return "inside";
  if (/google\./.test(h)) return "google";
  if (/naver\.(com|me)$/.test(h)) return /cafe\./.test(h) ? "naver-cafe" : /blog\./.test(h) ? "naver-blog" : "naver";
  if (/daum\.net$|kakao\.com$/.test(h)) return "daum-kakao";
  if (/bing\.com$/.test(h)) return "bing";
  if (/goodmok\.co\.kr$/.test(h)) return "goodmok";
  if (/youtube\.com$|youtu\.be$/.test(h)) return "youtube";
  return "other";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST" || !SB_URL || !SB_KEY) return res.status(204).end();
  const ua = String(req.headers["user-agent"] || "");
  if (!ua || BOT.test(ua)) return res.status(204).end();
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  if (b && typeof b !== "object") b = {};
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const h = createHash("sha256").update(`V|${day}|${ip}|${ua}|${SB_KEY.slice(-16)}`).digest("hex").slice(0, 32);
  try { await sb("rpc/visit_hit", { method: "POST", body: { p_h: h, p_grp: grpOf(b?.p), p_ref: refOf(b?.r) } }); } catch {}
  return res.status(204).end();
}

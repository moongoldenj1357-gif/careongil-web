// 목록 API 요청 횟수 제한 — 같은 사람(IP 해시)이 10분에 너무 많이 부르면 잠시 쉬게 함
//  일반 이용자는 닿기 어려운 수준(10분 300번), 프로그램으로 전국을 긁어 가는 것만 막는 용도
//  저장: api_hits(키, 10분 칸, 횟수) — IP는 그대로 저장하지 않고 되돌릴 수 없는 해시로만
import { createHash } from "node:crypto";
import { sb, SB_URL, SB_KEY } from "./db.js";

const BOT_OK = /googlebot|bingbot|yeti|daumoa|naverbot/i;   // 검색엔진 로봇은 제한하지 않음
export const ipOf = (req) => String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();

// 제한에 걸리면 429 응답을 보내고 true를 돌려줌. DB 오류 땐 막지 않음(서비스가 먼저)
export async function limited(req, res, scope = "api", max = 300, weight = 1) {
  try {
    if (!SB_URL || !SB_KEY || BOT_OK.test(String(req.headers["user-agent"] || ""))) return false;
    const h = createHash("sha256").update(`RL|${ipOf(req)}|${SB_KEY.slice(-16)}`).digest("hex").slice(0, 24);
    const n = Number(await sb("rpc/rate_hit", { method: "POST", body: { p_k: `${scope}:${h}`, p_w: weight } }));
    if (!Number.isFinite(n)) return false;
    if (n <= max) return false;
    res.setHeader("Retry-After", "600");
    res.setHeader("Cache-Control", "no-store");
    res.status(429).json({ 오류: "짧은 시간에 요청이 너무 많아 잠시 멈췄습니다. 10분 뒤 다시 이용해 주세요." });
    return true;
  } catch { return false; }
}

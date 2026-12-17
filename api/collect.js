// 케어온길 수집기 — Supabase 자동 작업(pg_cron)이 주기적으로 부름. 한 번에 50초 안쪽만 일하고 다음 번에 이어서 함.
//  ?code=관리자코드&mode=list    → 전국 목록(모든 유형) 한 바퀴 (이어하기)
//  ?code=관리자코드&mode=detail  → 상세가 없거나 30일 지난 기관부터 채움 (하루 9,000번 안쪽)
//  ?code=관리자코드&mode=status  → 진행 상황
//  ?code=관리자코드&mode=hosp    → 요양병원(심평원): 하루 한 번 목록 → 상세(병상·진료과목·평가)가 없거나 30일 지난 곳부터
//  ?code=관리자코드&mode=benefit → 보조금24(공공서비스 혜택) 중 노인·돌봄·장기요양 관련 저장 (하루 한 번, 쪽 단위로 이어서)
//  ?code=관리자코드&mode=pgeo   → LH 영구임대 단지(lh_perm) 주소를 좌표로 (복지용구 창업 지도용)
//  ?code=관리자코드&mode=hprobe  → 심평원(요양병원) API 응답 항목 확인용 (저장 안 함)
//  ?code=관리자코드&mode=geo     → 주소 → 좌표(카카오) 채우기. 좌표 없는 기관부터, 하루 GEO_DAILY(기본 30,000)번 안쪽
import { SIDOS, PRIORITY, STAY, listPage, detail } from "../lib/ltc.js";
import { geocode } from "../lib/kakao.js";
import { probe as hiraProbe, regionMatcher, hospListPage, hospBasisRow, hospDetail } from "../lib/hira.js";
import { saveListPage, saveCondPage, allIds } from "../lib/gov24.js";
export const config = { maxDuration: 60 };
const SB_URL = (process.env.SUPABASE_URL ?? "").trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
const SB_KEY = process.env.SUPABASE_SECRET_KEY ?? "";
const H = (x = {}) => ({ apikey: SB_KEY, "Content-Type": "application/json", ...(SB_KEY.startsWith("sb_") ? {} : { Authorization: `Bearer ${SB_KEY}` }), ...x });
async function sb(method, path, body, extra) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { method, headers: H(extra), body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); if (!r.ok) throw new Error(`DB ${r.status}: ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const getState = async (id) => ((await sb("GET", `collect_state?id=eq.${id}&select=val`))?.[0]?.val) || {};
const setState = (id, val) => sb("POST", "collect_state?on_conflict=id", [{ id, val, updated_at: new Date().toISOString() }], { Prefer: "resolution=merge-duplicates,return=minimal" });
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const DAILY_DETAIL = Number(process.env.DETAIL_DAILY_CALLS || 9000);

export default async function handler(req, res) {
  const q = req.query || {};
  if (!process.env.ADMIN_CODE || q.code !== process.env.ADMIN_CODE) return res.status(403).json({ 오류: "관리자 코드가 필요해요" });
  if (!SB_URL || !SB_KEY) return res.status(500).json({ 오류: "SUPABASE_URL / SUPABASE_SECRET_KEY 환경변수가 없어요" });
  const t0 = Date.now(), left = () => 48000 - (Date.now() - t0);
  try {
    if (q.mode === "hprobe") return res.status(200).json(await hiraProbe());
    if (q.mode === "status") {
      const [L, D] = await Promise.all([getState("list"), getState("detail")]);
      const cnt = async (f) => { const r = await fetch(`${SB_URL}/rest/v1/ltc_insts?select=sym&${f}`, { method: "HEAD", headers: H({ Prefer: "count=exact", Range: "0-0" }) }); return Number((r.headers.get("content-range") || "/0").split("/")[1]); };
      const by = {}; for (const k of [...PRIORITY, "tool"]) by[k] = { 전체: await cnt(`kind=eq.${k}`), 상세완료: await cnt(`kind=eq.${k}&detail_at=not.is.null`), ...(STAY.includes(k) ? { 비급여등완료: await cnt(`kind=eq.${k}&extra_at=not.is.null`) } : {}) };
      return res.status(200).json({ 목록: L, 상세: D, 종류별: by });
    }
    if (q.mode === "list") {
      const st = await getState("list");
      if (st.day === today() && st.done) return res.status(200).json({ 목록: "오늘 이미 끝남", ...st });
      // 날짜가 바뀌어도 어제 한 바퀴를 다 못 돌았으면 멈춘 곳부터 이어서 돎 (처음부터 다시 하면 뒤쪽 시·도가 영영 갱신되지 않음)
      let s = st.day === today() ? st
        : (st.day && !st.done && st.i < SIDOS.length) ? { ...st, day: today(), from: st.from || st.day, lastErr: undefined }
        : { day: today(), from: today(), i: 0, page: 1, got: 0, saved: 0, done: false };
      let busy = 0;
      while (left() > 8000 && s.i < SIDOS.length) {
        let page;
        try { page = await listPage(SIDOS[s.i], s.page); }
        catch (e) {
          // 상세 수집과 겹쳐 초당 한도에 걸리면 잠깐 쉬었다가 같은 쪽을 다시 받음 (오늘 한도 초과 등은 멈춤)
          if (/초당/.test(e.message) && ++busy <= 6 && left() > 12000) { await new Promise((r) => setTimeout(r, 3000)); continue; }
          // 같은 쪽에서 3번(약 15분) 연속 막히면 그 쪽은 건너뛰고 다음 시·도로 (한 곳에 걸려 뒤쪽 지역이 영영 갱신되지 않는 일 방지)
          const key = `${SIDOS[s.i]}:${s.page}`;
          s.fail = s.failAt === key ? (s.fail || 0) + 1 : 1; s.failAt = key;
          s.lastErr = e.message.slice(0, 120);
          if (s.fail >= 3) { s.skipped = [...(s.skipped || []), key].slice(-20); s.i++; s.page = 1; s.got = 0; s.fail = 0; s.failAt = null; busy = 0; await setState("list", s); continue; }
          await setState("list", s);
          return res.status(200).json({ 목록: "잠시 멈춤 — 조금 뒤 다시 불러 주시면 이어서 받습니다", ...s, 다음시도: SIDOS[s.i] || null });
        }
        const { total, rows } = page;
        if (rows.length) await sb("POST", "ltc_insts?on_conflict=sym,pttn", rows, { Prefer: "resolution=merge-duplicates,return=minimal" });
        s.saved += rows.length; s.got = (s.got || 0) + rows.length;
        if (!rows.length || s.got >= total) { s.i++; s.page = 1; s.got = 0; } else s.page++;
        await setState("list", s);   // 한 쪽 받을 때마다 저장 (중간에 끊겨도 이어서)
        await new Promise((r) => setTimeout(r, 300));
      }
      if (s.i >= SIDOS.length) s.done = true;
      await setState("list", s);
      return res.status(200).json({ 목록: s.done ? "한 바퀴 끝" : "이어서 계속", ...s, 다음시도: SIDOS[s.i] || null });
    }
    if (q.mode === "detail") {
      let d = await getState("detail"); if (d.day !== today() || q.reset === "1") d = { day: today(), calls: 0, done: 0, errors: 0 };
      if (d.calls >= DAILY_DETAIL) return res.status(200).json({ 상세: "오늘 한도까지 했어요", ...d });
      const old = new Date(Date.now() - 30 * 864e5).toISOString();
      let worked = 0;
      // 복지용구 사업소(tool)는 주소·전화만 받으면 되므로 맨 뒤에
      for (const kind of [...PRIORITY, "tool"]) {
        while (left() > 10000 && d.calls < DAILY_DETAIL) {
          // 입소형은 인력·시설·비급여(extra_at)가 아직 없는 곳도 다시 받음
          const need = STAY.includes(kind) ? `or=(detail_at.is.null,detail_at.lt.${old},extra_at.is.null)` : `or=(detail_at.is.null,detail_at.lt.${old})`;
          const rows = await sb("GET", `ltc_insts?select=sym,pttn,kind&kind=eq.${kind}&${need}&order=detail_at.asc.nullsfirst&limit=3`);
          if (!rows.length) break;
          const outs = await Promise.all(rows.map(async (r) => {
            try { const x = await detail(r.sym, r.pttn, r.kind); d.calls += x.calls; return { ...r, ...x.row }; }
            catch (e) {
              d.errors++; d.calls += STAY.includes(r.kind) ? 4 : 2; d.lastErr = e.message.slice(0, 120);
              if (/오늘 호출 한도/.test(e.message)) d.calls = DAILY_DETAIL;
              // 실패한 곳은 내일 다시 받도록 (29일 전으로 표시)
              const back = new Date(Date.now() - 29 * 864e5).toISOString();
              return { ...r, detail_at: back, ...(STAY.includes(r.kind) ? { extra_at: back } : {}), detail_err: e.message.slice(0, 200) };
            }
          }));
          for (const o of outs) { const { sym, pttn, kind: _k, ...patch } = o; await sb("PATCH", `ltc_insts?sym=eq.${sym}&pttn=eq.${encodeURIComponent(pttn)}`, patch, { Prefer: "return=minimal" }); }
          d.done += outs.length; worked += outs.length;
        }
        if (left() <= 10000 || d.calls >= DAILY_DETAIL) break;
      }
      await setState("detail", d);
      return res.status(200).json({ 상세: worked ? "채우는 중" : "채울 기관 없음", 이번에: worked, ...d });
    }
    if (q.mode === "benefit") {
      let b = await getState("benefit"); if (b.day !== today() || q.reset === "1") b = { day: today(), step: "list", page: 1, pages: null, saved: 0, cond: 0, log: [] };
      if (b.step === "done") return res.status(200).json({ 혜택: "오늘 이미 끝남", ...b });
      const names = b.step === "list" ? await sb("GET", "sgg_names?select=sido_cd,sgg_cd,sgg_nm") : null, match = names ? regionMatcher(names) : null;
      const ids = b.step === "cond" ? await allIds() : null;
      while (left() > 18000 && b.step !== "done") {
        let r; try { r = b.step === "list" ? await saveListPage(b.page, match, names) : await saveCondPage(b.page, ids); } catch (e) { b.lastErr = e.message.slice(0, 160); break; }
        b.log = [...(b.log || []).slice(-6), { 단계: b.step, ...r, 항목예: b.page === 1 ? r.항목예 : undefined }];
        if (r.오류) { b.lastErr = r.오류; break; }
        b.pages = r.쪽수; if (b.step === "list") b.saved += r.저장; else b.cond += r.조건저장;
        if (b.page >= r.쪽수) { if (b.step === "list") { b.step = "cond"; b.page = 1; break; } else b.step = "done"; } else b.page++;
      }
      await setState("benefit", b);
      return res.status(200).json({ 혜택: b });
    }
    if (q.mode === "hosp") {
      let h = await getState("hosp"); if (h.day !== today() || q.reset === "1") h = { day: today(), page: 1, listDone: false, listed: 0, noRegion: 0, done: 0, errors: 0 };
      // 1) 목록 (하루 한 번, 300개씩 쪽 단위로 이어서)
      if (!h.listDone) {
        const match = regionMatcher(await sb("GET", "sgg_names?select=sido_cd,sgg_cd,sgg_nm"));
        while (left() > 15000 && !h.listDone) {
          let pg; try { pg = await hospListPage(h.page); } catch (e) { h.lastErr = e.message.slice(0, 120); break; }
          const rows = pg.items.filter((o) => o.ykiho).map((o) => hospBasisRow(o, match, today()));
          // 지역 이름으로 못 맞춘 곳은 좌표로 가장 가까운 장기요양기관의 지역을 씀
          for (const r of rows.filter((x) => !x.sgg_cd && x.lat && x.lng)) {
            const d = 0.03, near = await sb("GET", `ltc_insts?select=sido_cd,sgg_cd,lat,lng&lat=gte.${r.lat - d}&lat=lte.${r.lat + d}&lng=gte.${r.lng - d}&lng=lte.${r.lng + d}&limit=200`);
            const best = near.sort((a, b) => ((a.lat - r.lat) ** 2 + (a.lng - r.lng) ** 2) - ((b.lat - r.lat) ** 2 + (b.lng - r.lng) ** 2))[0];
            if (best) { r.sido_cd = best.sido_cd; r.sgg_cd = best.sgg_cd; }
          }
          h.noRegion += rows.filter((x) => !x.sgg_cd).length;
          if (rows.length) await sb("POST", "ltc_hosps?on_conflict=ykiho", rows, { Prefer: "resolution=merge-duplicates,return=minimal" });
          h.listed += rows.length;
          if (!pg.items.length || h.listed >= pg.total) h.listDone = true; else h.page++;
          await setState("hosp", h);
        }
      }
      // 2) 상세 (한 번에 4곳씩 동시에)
      const old = new Date(Date.now() - 30 * 864e5).toISOString();
      let worked = 0;
      while (h.listDone && left() > 12000) {
        const rows = await sb("GET", `ltc_hosps?select=ykiho&or=(detail_at.is.null,detail_at.lt.${old})&order=detail_at.asc.nullsfirst&limit=4`);
        if (!rows.length) break;
        await Promise.all(rows.map(async ({ ykiho }) => {
          let patch;
          try { patch = await hospDetail(ykiho); h.done++; }
          catch (e) { h.errors++; h.lastErr = e.message.slice(0, 120); patch = { detail_at: new Date(Date.now() - 29 * 864e5).toISOString() }; }   // 내일 다시
          await sb("PATCH", `ltc_hosps?ykiho=eq.${encodeURIComponent(ykiho)}`, patch, { Prefer: "return=minimal" });
        }));
        worked += rows.length;
      }
      await setState("hosp", h);
      return res.status(200).json({ 요양병원: !h.listDone ? "목록 받는 중" : worked ? "상세 채우는 중" : "채울 곳 없음", 이번에: worked, ...h });
    }
    if (q.mode === "pgeo") {
      let ok = 0, miss = 0;
      while (left() > 8000) {
        const rows = await sb("GET", "lh_perm?select=code,addr&geo_at=is.null&limit=40");
        if (!rows.length) break;
        await Promise.all(rows.map(async (r) => {
          const a = String(r.addr || "");
          let p = await geocode(a).catch(() => null);
          // 통합된 시·도 이름을 카카오가 아직 모르면 옛 이름·시도 없이 한 번 더
          if (!p && /^전남광주통합특별시/.test(a)) p = await geocode(a.replace(/^전남광주통합특별시/, /광산구|북구|서구|남구|동구/.test(a.split(" ")[1] || "") ? "광주광역시" : "전라남도")).catch(() => null);
          if (!p) p = await geocode(a.split(" ").slice(1).join(" ")).catch(() => null);
          if (p) ok++; else miss++;
          await sb("PATCH", `lh_perm?code=eq.${encodeURIComponent(r.code)}`, { lat: p?.lat ?? null, lng: p?.lng ?? null, geo_at: new Date().toISOString() }, { Prefer: "return=minimal" });
        }));
      }
      return res.status(200).json({ 영구임대좌표: { 이번에_찾음: ok, 못찾음: miss } });
    }
    if (q.mode === "geo") {
      // 기관 주소의 좌표 ("가까운 순" 정렬용). 주소가 바뀌면 DB 트리거가 좌표를 비워 다시 채움
      let g = await getState("geo"); if (g.day !== today()) g = { day: today(), calls: 0, ok: 0, miss: 0 };
      const LIMIT = Number(process.env.GEO_DAILY || 30000);
      let worked = 0, stop = false;
      while (!stop && left() > 6000 && g.calls < LIMIT) {
        const rows = await sb("GET", `ltc_insts?select=sym,pttn,addr&geo_at=is.null&addr=not.is.null&limit=40`);
        if (!rows.length) break;
        for (let i = 0; i < rows.length; i += 8) {
          await Promise.all(rows.slice(i, i + 8).map(async (r) => {
            g.calls++;
            let p = null;
            try { p = await geocode(r.addr); } catch (e) { g.lastErr = e.message.slice(0, 120); stop = true; return; }
            if (p) g.ok++; else g.miss++;
            await sb("PATCH", `ltc_insts?sym=eq.${r.sym}&pttn=eq.${encodeURIComponent(r.pttn)}`, { lat: p?.lat ?? null, lng: p?.lng ?? null, geo_at: new Date().toISOString() }, { Prefer: "return=minimal" });
          }));
        }
        worked += rows.length;
      }
      await setState("geo", g);
      return res.status(200).json({ 좌표: worked ? "채우는 중" : "채울 기관 없음", 이번에: worked, ...g });
    }
    return res.status(400).json({ 오류: "mode=list | detail | status | geo | hosp | hprobe | benefit | pgeo" });
  } catch (e) { return res.status(500).json({ 오류: e.message }); }
}

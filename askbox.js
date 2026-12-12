// 케어온길 비즈 — 문의·불편 신고 버튼 + 보고서 만족도
//  <script defer src="/askbox.js" data-page="biz"></script>
//  · 오른쪽 아래 '문의·불편 신고' 버튼 → 결제/보고서/그 밖의 문의 → /api/feedback (결제·보고서 문의는 운영자 카톡으로 바로 알림)
//  · 주소에 ?t=(신청 열쇠)가 있으면 함께 보내 신청번호를 서버에서 찾음 (고객이 번호를 적지 않아도 됨)
//  · window.cogRate(t): 보고서 아래 만족도(별 1~5) 칸. 별 2개 이하는 운영자 카톡 알림.
(() => {
  const me = document.currentScript, PAGE = (me && me.dataset.page) || location.pathname;
  const T = new URLSearchParams(location.search).get("t") || "";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const css = `
.cogq-btn{position:fixed;right:16px;bottom:16px;z-index:50;background:#2f6b4f;color:#fff;border:0;border-radius:999px;padding:11px 16px;font:inherit;font-weight:700;font-size:.92rem;box-shadow:0 4px 14px rgba(0,0,0,.18);cursor:pointer}
.cogq-dlg{border:0;border-radius:16px;max-width:460px;width:calc(100% - 28px);padding:20px;font:inherit;color:#1f2a24}
.cogq-dlg::backdrop{background:rgba(0,0,0,.35)}
.cogq-dlg h3{margin:0 0 6px;font-size:1.1rem}.cogq-dlg p{margin:4px 0;color:#5d6a62;font-size:.88rem}
.cogq-kinds{display:grid;gap:6px;margin:12px 0}
.cogq-kinds label{border:1px solid #e4ded2;border-radius:10px;padding:9px 12px;cursor:pointer;font-size:.93rem}
.cogq-kinds label:has(input:checked){border-color:#2f6b4f;background:#e6f0ea;font-weight:700}
.cogq-dlg textarea,.cogq-dlg input[type=text]{width:100%;box-sizing:border-box;border:1px solid #e4ded2;border-radius:10px;padding:10px;font:inherit;font-size:.93rem}
.cogq-dlg textarea{min-height:96px;resize:vertical}
.cogq-row{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}
.cogq-row button{border:1px solid #e4ded2;background:#fff;border-radius:10px;padding:9px 14px;font:inherit;cursor:pointer}
.cogq-row .pri{background:#2f6b4f;border-color:#2f6b4f;color:#fff;font-weight:700}
.cogq-err{color:#b4472f;font-weight:700;font-size:.88rem;min-height:1em}
.cogq-rate{background:#fff;border:1px solid #e4ded2;border-radius:14px;padding:18px 20px;margin:0 0 24px}
.cogq-rate h2{margin:0 0 4px;font-size:1.05rem;border:0;padding:0}
.cogq-stars{display:flex;gap:4px;margin:10px 0}.cogq-stars button{border:0;background:none;font-size:2rem;line-height:1;cursor:pointer;color:#d9d3c6;padding:0 2px}
.cogq-stars button.on{color:#f5a35c}
@media print{.cogq-btn,.cogq-rate{display:none!important}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.append(st);

  async function send(body) {
    const r = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ page: PAGE, t: T || undefined, ...body }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.오류 || "보내지 못했습니다. 잠시 뒤 다시 해 주세요");
    return j;
  }

  // ① 문의·불편 신고
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "cogq-btn"; btn.textContent = "💬 문의·불편 신고";
  const dlg = document.createElement("dialog"); dlg.className = "cogq-dlg";
  dlg.innerHTML = `<form method="dialog" id="cogqF">
    <h3>문의·불편 신고</h3>
    <p>남겨 주신 내용은 운영자에게 바로 전달됩니다. ${T ? "<b>이 신청의 신청번호가 함께 전달됩니다.</b>" : "신청하신 분은 신청번호를 함께 적어 주시면 빨리 확인할 수 있습니다."}</p>
    <div class="cogq-kinds">
      <label><input type="radio" name="k" value="pay"> 💳 결제가 잘 안 돼요</label>
      <label><input type="radio" name="k" value="report"> 📄 보고서 내용이 이상하거나 안 열려요</label>
      <label><input type="radio" name="k" value="biz" checked> ✏️ 그 밖의 문의·불편·제안</label>
    </div>
    <textarea id="cogqT" maxlength="1000" placeholder="어떤 화면에서 무엇이 불편하셨는지 적어 주세요."></textarea>
    <input type="text" id="cogqC" maxlength="100" placeholder="답변 받을 연락처 (선택: 휴대폰 또는 이메일)" style="margin-top:8px">
    <input type="text" id="cogqH" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
    <p style="font-size:.78rem">연락처는 답변에만 쓰고, 처리 후 1년 이내에 지웁니다. 급하시면 031-818-6336으로 전화 주세요.</p>
    <div class="cogq-err" id="cogqE"></div>
    <div class="cogq-row"><button type="button" id="cogqX">닫기</button><button type="submit" class="pri" id="cogqS">보내기</button></div>
  </form>`;
  const mount = () => { document.body.append(btn, dlg); };
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount);
  btn.addEventListener("click", () => { dlg.querySelector("#cogqE").textContent = ""; dlg.showModal(); });
  dlg.addEventListener("click", (e) => { if (e.target.id === "cogqX") dlg.close(); });
  dlg.addEventListener("submit", async (e) => {
    e.preventDefault();
    const $ = (s) => dlg.querySelector(s), text = $("#cogqT").value.trim();
    if (text.length < 5) { $("#cogqE").textContent = "내용을 5글자 이상 적어 주세요"; return; }
    $("#cogqS").disabled = true; $("#cogqS").textContent = "보내는 중…";
    try {
      const j = await send({ kind: dlg.querySelector("input[name=k]:checked").value, text, contact: $("#cogqC").value.trim(), hp: $("#cogqH").value });
      dlg.querySelector("form").innerHTML = `<h3>잘 받았습니다 🙏</h3><p>${j.urgent ? "운영자에게 바로 알림이 갔습니다. 확인하는 대로 처리하겠습니다." : "운영자가 확인하고 서비스 개선에 반영하겠습니다."}${j.contact ? " 남겨 주신 연락처로 답변드리겠습니다." : ""}</p><div class="cogq-row"><button type="button" id="cogqX" class="pri">닫기</button></div>`;
    } catch (er) { $("#cogqE").textContent = er.message; $("#cogqS").disabled = false; $("#cogqS").textContent = "보내기"; }
  });

  // ② 보고서 만족도 (report.html에서 발행된 보고서일 때만 부름)
  window.cogRate = function (anchor) {
    if (!T) return;
    let done = false; try { done = !!localStorage.getItem("cog_rated_" + T); } catch {}
    const box = document.createElement("section"); box.className = "cogq-rate";
    if (done) { box.innerHTML = `<h2>만족도를 남겨 주셔서 감사합니다</h2><p class="muted" style="margin:0">더 하실 말씀이 있으면 오른쪽 아래 '문의·불편 신고'를 이용해 주세요.</p>`; anchor.after(box); return; }
    box.innerHTML = `<h2>이 보고서가 도움이 되셨나요?</h2><p class="muted" style="margin:0">별점과 한 줄 의견을 남겨 주시면 다음 보고서를 더 좋게 만드는 데 씁니다.</p>
      <div class="cogq-stars">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-n="${n}" aria-label="별 ${n}개">★</button>`).join("")}</div>
      <textarea maxlength="500" placeholder="(선택) 좋았던 점, 아쉬운 점, 더 보고 싶은 내용" style="width:100%;box-sizing:border-box;border:1px solid #e4ded2;border-radius:10px;padding:10px;font:inherit;min-height:60px"></textarea>
      <div class="cogq-row"><span class="cogq-err" style="margin-right:auto"></span><button type="button" class="pri">보내기</button></div>`;
    anchor.after(box);
    let n = 0; const stars = [...box.querySelectorAll(".cogq-stars button")];
    stars.forEach((b) => b.addEventListener("click", () => { n = +b.dataset.n; stars.forEach((x) => x.classList.toggle("on", +x.dataset.n <= n)); }));
    const go = box.querySelector(".cogq-row .pri"), er = box.querySelector(".cogq-err");
    go.addEventListener("click", async () => {
      if (!n) { er.textContent = "별점을 먼저 골라 주세요"; return; }
      go.disabled = true; go.textContent = "보내는 중…";
      try {
        await send({ kind: "rate", rating: n, text: box.querySelector("textarea").value.trim() });
        try { localStorage.setItem("cog_rated_" + T, String(n)); } catch {}
        box.innerHTML = `<h2>감사합니다 🙏</h2><p class="muted" style="margin:0">${n <= 2 ? "불편을 드려 죄송합니다. 운영자가 바로 확인하겠습니다. 바로잡을 내용이 있으면 고쳐서 다시 발행해 드립니다." : "남겨 주신 의견은 보고서 개선에 반영하겠습니다."}</p>`;
      } catch (e) { er.textContent = e.message; go.disabled = false; go.textContent = "보내기"; }
    });
  };
})();

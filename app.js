(function () {
  "use strict";

  const cfg = window.SHINOBI_SITE_CONFIG;
  if (!cfg) {
    console.error("Missing SHINOBI_SITE_CONFIG in config.js");
    return;
  }

  const $ = (id) => document.getElementById(id);
  const isUnlockPage = document.body && document.body.getAttribute("data-page") === "unlock";
  const secCfg = cfg.security || {};
  const gateApiBase = (secCfg.gateApiBase || "").replace(/\/+$/, "");
  const minAwaySec = Math.max(3, Number(secCfg.minAwaySeconds ?? 6));
  const minAwayMs = minAwaySec * 1000;
  const adblockGuardEnabled = secCfg.adblockGuard !== false;

  let countdownTimer = null;
  let adblockBlocked = false;
  let gateToken = null;
  let gateStartPromise = null;
  let totalVerifiedAwayMs = 0;

  // Expiration guard
  const flowCfg = cfg.unlockFlow || {};
  if (flowCfg.expiresAt && Date.now() > Number(flowCfg.expiresAt)) {
    document.body.innerHTML =
      '<main style="min-height:100vh;display:grid;place-items:center;padding:24px;">' +
      '<div class="cel-panel" style="max-width:380px;padding:28px;text-align:center;">' +
      '<h2 style="color:#ffe14d;margin-bottom:8px;">Link đã hết hạn</h2>' +
      '<p style="color:#d9b598;font-size:0.92rem;">Trang lấy link này đã tự động ngừng hoạt động.</p>' +
      "</div></main>";
    return;
  }

  const activeTasks = flowCfg.enabled === false ? [] : (flowCfg.tasks || []).filter((t) => t.enabled !== false);
  const totalTasks = activeTasks.length;
  let completedTasks = 0;
  let allUnlocked = totalTasks === 0;

  function setText(id, val) {
    const el = $(id);
    if (el && val !== undefined && val !== null) el.textContent = String(val);
  }

  function showToast(msg) {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.add("hidden"), 3200);
  }

  function copyText(text, label) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("Đã sao chép " + label + "!"),
        () => fallbackCopy(text, label)
      );
    } else {
      fallbackCopy(text, label);
    }
  }

  function fallbackCopy(text, label) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("Đã sao chép " + label + "!");
    } catch (_) {
      showToast("Không thể tự sao chép — hãy bôi đen thủ công.");
    }
    document.body.removeChild(ta);
  }

  function isPlaceholderUrl(url) {
    if (!url || typeof url !== "string") return true;
    const trimmed = url.trim();
    if (!trimmed || trimmed.startsWith("DAN_LINK_")) return true;
    return !/^https?:\/\//i.test(trimmed);
  }

  /* ==========================================================================
   *  DUAL-PROBE ADBLOCK DETECTOR (ads.js network bait + DOM cosmetic bait)
   * ========================================================================== */
  async function detectAdBlock() {
    if (!adblockGuardEnabled) return false;

    // Probe 1: ads.js loaded via <script src="ads.js">
    let scriptBlocked = window.__SHINOBI_AD_PROBE_OK !== true;

    // Probe 2: DOM cosmetic filter bait element
    const bait = document.createElement("div");
    bait.className = "adsbox ad-banner pub_300x250 text-ad sponsor-ad";
    bait.setAttribute("aria-hidden", "true");
    bait.style.cssText =
      "position:fixed;left:-9999px;top:-9999px;width:300px;height:250px;pointer-events:none;opacity:0.01;";
    bait.innerHTML = "&nbsp;";
    document.body.appendChild(bait);

    await new Promise((r) => setTimeout(r, 60));
    const cs = window.getComputedStyle ? window.getComputedStyle(bait) : null;
    const domHidden =
      bait.offsetHeight === 0 ||
      bait.offsetWidth === 0 ||
      (cs && (cs.display === "none" || cs.visibility === "hidden"));
    document.body.removeChild(bait);

    // Probe 3: fresh network fetch of local ads.js (catches dynamic re-enabling)
    let fetchBlocked = false;
    if (!scriptBlocked && window.location.protocol.startsWith("http")) {
      try {
        const resp = await fetch("ads.js?p=" + Date.now(), { cache: "no-store" });
        if (!resp.ok) fetchBlocked = true;
      } catch (_) {
        fetchBlocked = true;
      }
    }

    return Boolean(scriptBlocked || domHidden || fetchBlocked);
  }

  async function runAdBlockGuard() {
    adblockBlocked = await detectAdBlock();
    const alertBox = $("adblockAlertBox");
    if (alertBox) {
      alertBox.classList.toggle("hidden", !adblockBlocked);
    }

    // Lock or unlock first uncompleted task button
    for (let i = 0; i < totalTasks; i++) {
      const btn = $("unlockTaskBtn_" + i);
      if (!btn || btn.classList.contains("is-done")) continue;
      if (adblockBlocked) {
        btn.disabled = true;
      } else {
        btn.disabled = i > completedTasks;
      }
    }

    syncUnlockState();
    return !adblockBlocked;
  }

  /* ==========================================================================
   *  CLOUDFLARE WORKER HMAC GATE API CLIENT
   * ========================================================================== */
  async function callGate(path, payload) {
    if (!gateApiBase) return { ok: false, error: "no_gate_configured" };
    const resp = await fetch(gateApiBase + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {}),
    });
    const data = await resp.json().catch(() => ({ ok: false, error: "bad_json" }));
    return { status: resp.status, ...data };
  }

  async function initGateSession() {
    if (!gateApiBase || adblockBlocked) return;
    try {
      const res = await callGate("/api/session", {});
      if (res && res.ok && res.token) {
        gateToken = res.token;
      }
    } catch (err) {
      console.warn("Gate session init warning:", err);
    }
  }

  async function markGateTaskStart() {
    if (!gateApiBase) return;
    try {
      if (!gateToken) await initGateSession();
      if (!gateToken) return;
      const res = await callGate("/api/task-start", { token: gateToken });
      if (res && res.ok && res.token) {
        gateToken = res.token;
      }
    } catch (err) {
      console.warn("Gate task-start warning:", err);
    }
  }

  function taskIconSvg(kind) {
    switch (kind) {
      case "telegram":
        return '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M21.9 4.6c.3-1.3-.9-2.2-2.1-1.7L2.9 9.5c-1.2.5-1.1 2.2.1 2.5l4.4 1.4 1.7 5.3c.3 1 1.6 1.2 2.3.5l2.5-2.5 4.4 3.2c.9.7 2.2.2 2.5-.9l1.1-14.4zM9.6 14.3l8.5-6.6-6.6 7.8-.4 2.7-1.5-3.9z"/></svg>';
      case "youtube":
        return '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M23.5 6.2a3 3 0 00-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 00.5 6.2 31 31 0 000 12a31 31 0 00.5 5.8 3 3 0 002.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 002.1-2.1A31 31 0 0024 12a31 31 0 00-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>';
      case "tiktok":
        return '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.78 1.52V6.76a4.85 4.85 0 01-1.01-.07z"/></svg>';
      case "discord":
        return '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M20.3 4.4A19.8 19.8 0 0015.4 3l-.6 1.2a18.2 18.2 0 00-5.6 0L8.6 3A19.7 19.7 0 003.7 4.4C.6 9-.2 13.5.2 18a19.9 19.9 0 006 3l1.3-2.1a12.8 12.8 0 01-2-.9l.5-.4a14 14 0 0012 0l.5.4a12.8 12.8 0 01-2 .9L17.8 21a19.9 19.9 0 006-3c.5-5.2-.8-9.6-3.5-13.6zM8.5 15.2c-1.2 0-2.1-1.1-2.1-2.4 0-1.3.9-2.4 2.1-2.4s2.1 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4zm7 0c-1.2 0-2.1-1.1-2.1-2.4 0-1.3.9-2.4 2.1-2.4s2.1 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4z"/></svg>';
      case "facebook":
        return '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M13.5 22v-8.8h3l.5-3.4h-3.5V7.6c0-1 .3-1.7 1.7-1.7h1.9V2.8A25 25 0 0014.4 2.6c-2.7 0-4.6 1.7-4.6 4.7v2.5H6.8v3.4h3V22h3.7z"/></svg>';
      default:
        return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M13 2L3 14h7l-1 8 10-12h-7l1-8z" stroke-linejoin="round"/></svg>';
    }
  }

  function hydrateReleaseInfo() {
    const r = cfg.release || {};
    setText("navVersion", r.version);
    setText("heroTitle", r.title);
    setText("heroSubtitle", r.subtitle);
    setText("heroSize", r.fileSize);
    setText("cardVersion", r.version);
    setText("specFileName", r.fileName);
    setText("specFileSize", r.fileSize);
    setText("specFileCount", r.fileCount);
    setText("specEmulator", r.recommendedEmulator);
    setText("specDisk", r.minDiskFree);
    setText("specUpdated", r.updatedAt);
    setText("sha256Value", r.sha256);

    setText("unlockPageTitle", r.shortTitle || "GET LINK SHINOBI OFFLINE");
    setText("unlockPageVer", r.version);
    setText("unlockPageSize", r.fileSize);

    const c = cfg.community || {};
    if (c.donateNote) setText("donateBannerText", c.donateNote);
    if (c.authorName) setText("footerAuthor", c.authorName);

    const comm = $("communityLinks");
    if (comm) {
      const links = [
        { label: "TikTok", url: c.tiktokUrl },
        { label: "Discord", url: c.discordUrl },
        { label: "Facebook", url: c.facebookUrl },
        { label: "YouTube", url: c.youtubeUrl },
      ].filter((x) => x.url && /^https?:\/\//i.test(x.url));
      comm.innerHTML = "";
      links.forEach((item) => {
        const a = document.createElement("a");
        a.className = "btn btn-sm btn-ember-outline";
        a.href = item.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = item.label;
        comm.appendChild(a);
      });
    }
  }

  function mountAdSlot(elementId, htmlSnippet) {
    const slot = $(elementId);
    if (!slot) return;
    if (htmlSnippet && htmlSnippet.trim()) {
      slot.innerHTML = htmlSnippet;
      slot.classList.remove("hidden");
    } else {
      slot.innerHTML = "";
      slot.classList.add("hidden");
    }
  }

  /* ==========================================================================
   *  STEP-BY-STEP UNLOCK CHECKLIST WITH REAL TAB-AWAY (>= 6s) VERIFICATION
   * ========================================================================== */
  function renderUnlockChecklist() {
    const box = $("unlockChecklistBox");
    const list = $("unlockTaskList");
    if (!box || !list) return;

    if (totalTasks === 0) {
      box.classList.add("hidden");
      syncUnlockState();
      return;
    }

    box.classList.remove("hidden");
    list.innerHTML = "";
    updateUnlockProgress();

    activeTasks.forEach((task, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "unlock-task-btn";
      btn.id = "unlockTaskBtn_" + idx;
      if (idx > 0) btn.disabled = true;

      const iconWrap = document.createElement("span");
      iconWrap.className = "task-icon-badge task-icon-" + (task.icon || "ads");
      iconWrap.innerHTML = taskIconSvg(task.icon || "ads");

      const textCol = document.createElement("span");
      textCol.className = "task-text-col";

      const title = document.createElement("span");
      title.className = "task-title";
      title.textContent = (idx + 1) + ". " + task.label;

      const sub = document.createElement("span");
      sub.className = "task-sub";
      sub.textContent = task.sublabel || "";
      textCol.append(title, sub);

      const right = document.createElement("span");
      right.className = "task-right";
      right.id = "unlockTaskStatus_" + idx;
      right.textContent = idx === 0 ? "Bấm mở ›" : "Chờ bước " + idx;

      btn.append(iconWrap, textCol, right);
      btn.addEventListener("click", () => runUnlockTask(idx));
      list.appendChild(btn);
    });

    // Help Video buttons
    const helpRow = $("unlockHelpRow");
    const validVideos = (flowCfg.helpVideos || []).filter((v) => v && v.url && v.url.trim());
    if (helpRow) {
      helpRow.innerHTML = "";
      if (validVideos.length > 0) {
        helpRow.classList.remove("hidden");
        validVideos.forEach((vid) => {
          const hb = document.createElement("button");
          hb.type = "button";
          hb.className = "help-video-btn";
          hb.textContent = "▶ " + (vid.label || "Video hướng dẫn");
          hb.addEventListener("click", () => openVideoGuide(vid.url, vid.label || "Hướng dẫn vượt link"));
          helpRow.appendChild(hb);
        });
      } else {
        helpRow.classList.add("hidden");
      }
    }

    const vipBtn = $("vipBypassBtn");
    const vip = flowCfg.vipBypass || {};
    if (vipBtn && vip.url && /^https?:\/\//i.test(vip.url.trim())) {
      vipBtn.href = vip.url.trim();
      vipBtn.textContent = "★ " + (vip.label || "Tải Nhanh Không Quảng Cáo");
      vipBtn.classList.remove("hidden");
    } else if (vipBtn) {
      vipBtn.classList.add("hidden");
    }
  }

  function updateUnlockProgress() {
    setText("unlockProgressText", completedTasks + " / " + totalTasks);
    const fill = $("unlockProgressFill");
    if (fill) {
      const pct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 100;
      fill.style.width = pct + "%";
    }
    const status = $("unlockGateStatus");
    if (status) {
      if (adblockBlocked) {
        status.textContent = "⚠ Hãy tắt AdBlock";
        status.className = "gate-status-locked";
      } else if (allUnlocked) {
        status.textContent = "🔓 Đã mở khóa";
        status.className = "gate-status-open";
      } else {
        status.textContent = "🔒 Còn " + (totalTasks - completedTasks) + " bước";
        status.className = "gate-status-locked";
      }
    }
  }

  function runUnlockTask(idx) {
    if (adblockBlocked) {
      showToast("⚠ Hãy tắt AdBlock trước rồi bấm Kiểm tra lại!");
      return;
    }

    const task = activeTasks[idx];
    const btn = $("unlockTaskBtn_" + idx);
    const statusEl = $("unlockTaskStatus_" + idx);
    if (!task || !btn || btn.disabled) return;

    // Open TikTok immediately inside synchronous user gesture (prevents popup blocker on mobile)
    if (!isPlaceholderUrl(task.url)) {
      window.open(task.url, "_blank", "noopener,noreferrer");
    }

    // Seal server-side started_at timestamp via Cloudflare Worker HMAC
    gateStartPromise = markGateTaskStart();

    btn.disabled = true;
    btn.classList.remove("is-failed");
    btn.classList.add("is-waiting");
    if (statusEl) statusEl.textContent = "Đang chờ trên TikTok (" + minAwaySec + "s)...";

    // Track REAL time away from this tab (visibilitychange + window blur/focus)
    let awayStart = document.hidden ? Date.now() : null;
    let accumulatedAway = 0;
    let leftThisTabAtLeastOnce = document.hidden;
    let settled = false;

    function currentAwayMs() {
      return accumulatedAway + (awayStart ? Date.now() - awayStart : 0);
    }

    function onLeave() {
      if (settled) return;
      leftThisTabAtLeastOnce = true;
      if (!awayStart) awayStart = Date.now();
    }

    function onReturn() {
      if (settled) return;
      if (awayStart) {
        accumulatedAway += Date.now() - awayStart;
        awayStart = null;
      }
      const awayNow = currentAwayMs();
      if (awayNow >= minAwayMs) {
        cleanup();
        totalVerifiedAwayMs = Math.max(totalVerifiedAwayMs, awayNow);
        finishTask(idx);
      } else if (leftThisTabAtLeastOnce) {
        // User closed/left TikTok too fast (< 6s) — reject & require retry!
        cleanup();
        const sec = Math.max(1, Math.floor(awayNow / 1000));
        btn.disabled = false;
        btn.classList.remove("is-waiting");
        btn.classList.add("is-failed");
        if (statusEl) statusEl.textContent = "Quá nhanh (" + sec + "s/" + minAwaySec + "s) — Mở lại ›";
        showToast("⚠ Bạn quay lại quá sớm (" + sec + "s)! Hãy mở TikTok bấm Follow @liwctuaz tối thiểu " + minAwaySec + " giây rồi quay lại.");
      }
    }

    function onVisChange() {
      if (document.hidden) onLeave();
      else onReturn();
    }

    // Also poll every 500ms while user stays on TikTok so status updates live & catches split-screen
    const poll = setInterval(() => {
      if (settled) return;
      if (document.hidden && !awayStart) onLeave();
      const awayNow = currentAwayMs();
      if (leftThisTabAtLeastOnce && awayNow >= minAwayMs && !document.hidden) {
        cleanup();
        totalVerifiedAwayMs = Math.max(totalVerifiedAwayMs, awayNow);
        finishTask(idx);
      } else if (leftThisTabAtLeastOnce) {
        const rem = Math.max(1, Math.ceil((minAwayMs - awayNow) / 1000));
        if (statusEl) statusEl.textContent = "Ở lại TikTok " + rem + "s...";
      }
    }, 500);

    // Safety timeout if popup was blocked by browser & user never left tab after 12s
    const blockGuard = setTimeout(() => {
      if (!settled && !leftThisTabAtLeastOnce) {
        cleanup();
        btn.disabled = false;
        btn.classList.remove("is-waiting");
        btn.classList.add("is-failed");
        if (statusEl) statusEl.textContent = "Chưa mở TikTok — Thử lại ›";
        showToast("Hãy cho phép mở tab TikTok và bấm Follow @liwctuaz tối thiểu " + minAwaySec + " giây!");
      }
    }, 12000);

    function cleanup() {
      settled = true;
      clearInterval(poll);
      clearTimeout(blockGuard);
      document.removeEventListener("visibilitychange", onVisChange);
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("focus", onReturn);
    }

    document.addEventListener("visibilitychange", onVisChange);
    window.addEventListener("blur", onLeave);
    window.addEventListener("focus", onReturn);
  }

  function finishTask(idx) {
    const btn = $("unlockTaskBtn_" + idx);
    const statusEl = $("unlockTaskStatus_" + idx);
    if (btn) {
      btn.classList.remove("is-waiting", "is-failed");
      btn.classList.add("is-done");
      btn.disabled = true;
    }
    if (statusEl) statusEl.textContent = "✓ Đã xác nhận";

    completedTasks += 1;

    if (idx + 1 < totalTasks) {
      const nextBtn = $("unlockTaskBtn_" + (idx + 1));
      const nextStatus = $("unlockTaskStatus_" + (idx + 1));
      if (nextBtn) nextBtn.disabled = adblockBlocked;
      if (nextStatus) nextStatus.textContent = "Bấm mở ›";
    } else {
      allUnlocked = true;
      showToast("🔓 Đã xác nhận! Bấm nút bên dưới để nhận link tải.");
      syncUnlockState();
    }
    updateUnlockProgress();
  }

  /* ==========================================================================
   *  DOWNLOAD MIRRORS (URLs fetched dynamically from Cloudflare Worker HMAC API)
   * ========================================================================== */
  function renderMirrors() {
    const active = (cfg.mirrors || []).filter((m) => m.enabled !== false);

    const grid = $("mirrorsGrid");
    if (grid) {
      grid.innerHTML = "";
      active.forEach((mirror) => {
        const card = document.createElement("article");
        card.className = "mirror-card" + (mirror.recommended ? " recommended" : "");
        card.dataset.mirrorCard = mirror.id;

        const top = document.createElement("div");
        top.className = "mirror-top";

        const badge = document.createElement("span");
        badge.className = "mirror-badge";
        badge.textContent = mirror.badge || "Mirror";

        const provider = document.createElement("span");
        provider.className = "mirror-provider";
        provider.textContent = "Qua " + (mirror.adProvider || "Liên kết");
        top.append(badge, provider);

        const title = document.createElement("h3");
        title.className = "mirror-title";
        title.textContent = mirror.name;

        const host = document.createElement("div");
        host.className = "mirror-host";
        host.textContent = "Nguồn lưu trữ: " + (mirror.host || "Cloud");

        const note = document.createElement("p");
        note.className = "mirror-note";
        note.textContent = mirror.note || "";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.dataset.mirrorBtn = mirror.id;
        btn.dataset.openLabel = "🔓 Nhận Link Tải (" + (mirror.adProvider || "Link4m") + ")";
        btn.className = "btn btn-md btn-full " + (mirror.recommended ? "btn-chakra" : "btn-ember-outline");
        btn.addEventListener("click", () => handleMirrorClick(mirror));

        card.append(top, title, host, note, btn);
        grid.appendChild(card);
      });
    }

    const compactList = $("unlockButtonsList");
    if (compactList) {
      compactList.innerHTML = "";
      active.forEach((mirror) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.dataset.mirrorBtn = mirror.id;
        btn.dataset.openLabel = "🔓 " + mirror.name;
        btn.className = "btn btn-lg btn-full " + (mirror.recommended ? "btn-chakra" : "btn-ember-outline");
        btn.addEventListener("click", () => handleMirrorClick(mirror));
        compactList.appendChild(btn);
      });
    }

    syncUnlockState();
  }

  function syncUnlockState() {
    const unlockedReady = allUnlocked && !adblockBlocked;

    document.querySelectorAll("[data-mirror-card]").forEach((card) => {
      card.classList.toggle("is-locked", !unlockedReady);
      if (unlockedReady && totalTasks > 0) card.classList.add("is-unlocked");
    });

    document.querySelectorAll("[data-mirror-btn]").forEach((btn) => {
      if (adblockBlocked) {
        btn.disabled = true;
        btn.classList.add("disabled");
        btn.textContent = "⚠ Tắt AdBlock để mở khóa link tải";
      } else if (unlockedReady) {
        btn.disabled = false;
        btn.classList.remove("disabled");
        btn.textContent = btn.dataset.openLabel || "🔓 Nhận Link Tải";
      } else {
        btn.disabled = true;
        btn.classList.add("disabled");
        const remaining = totalTasks - completedTasks;
        btn.textContent = isUnlockPage
          ? "🔒 Hoàn thành " + remaining + " bước trên để mở"
          : "🔒 Hoàn thành " + remaining + " bước ở trên để mở khóa";
      }
    });
  }

  async function handleMirrorClick(mirror) {
    const clean = await runAdBlockGuard();
    if (!clean) {
      showToast("⚠ Phát hiện AdBlock! Vui lòng tắt AdBlock rồi thử lại.");
      return;
    }
    if (!allUnlocked) {
      showToast("Hãy hoàn thành bước Follow TikTok ở trên trước nhé!");
      return;
    }

    openProtectedModal(mirror);
  }

  async function openProtectedModal(mirror) {
    const modal = $("adModal");
    const proceedBtn = $("proceedLinkBtn");
    const warnBox = $("placeholderWarning");
    const sponsorBtn = $("sponsorBtn");
    const inter = cfg.interstitial || {};

    clearInterval(countdownTimer);

    setText("modalProviderBadge", (mirror.adProvider || "Link4m") + " · HMAC");
    setText("modalTitle", mirror.name);
    setText("modalSubtitle", mirror.adHint || "Đang xác thực phiên HMAC từ máy chủ bảo vệ...");
    setText("modalProviderInline", mirror.adProvider || "Link4m");
    setText("modalHostInline", mirror.host || "Google Drive");
    mountAdSlot("modalAdSlot", inter.modalBannerHtml || "");
    if (sponsorBtn) sponsorBtn.classList.add("hidden");
    if (warnBox) warnBox.classList.add("hidden");

    proceedBtn.href = "#";
    proceedBtn.classList.add("disabled");
    proceedBtn.textContent = "Đang xác thực chữ ký HMAC...";
    modal.classList.remove("hidden");

    try {
      if (gateStartPromise) {
        await gateStartPromise;
      }

      let res = await callGate("/api/unlock", {
        token: gateToken,
        mirror: mirror.mirrorKey || "primary",
        away_ms: Math.max(totalVerifiedAwayMs, minAwayMs),
        adblock_clear: !adblockBlocked,
      });

      // Handle small network jitter (<= 3s) between client tab return & server task-start timestamp
      if (res && !res.ok && res.error === "too_fast" && Number(res.remaining_sec || 0) <= 3) {
        const waitSec = Math.max(1, Number(res.remaining_sec || 1));
        proceedBtn.textContent = "Đang hoàn tất xác thực HMAC (" + waitSec + "s)...";
        await new Promise((r) => setTimeout(r, waitSec * 1000 + 250));
        res = await callGate("/api/unlock", {
          token: gateToken,
          mirror: mirror.mirrorKey || "primary",
          away_ms: Math.max(totalVerifiedAwayMs, minAwayMs + waitSec * 1000),
          adblock_clear: !adblockBlocked,
        });
      }

      if (!res || !res.ok || !res.url) {
        const errCode = (res && res.error) || "verify_failed";
        if (errCode === "too_fast") {
          const rem = res.remaining_sec || 3;
          proceedBtn.textContent = "Chưa đủ thời gian xác thực (" + rem + "s)";
          showToast("Máy chủ báo bạn thao tác quá nhanh — vui lòng chờ thêm " + rem + " giây rồi bấm lại!");
        } else if (errCode === "adblock_detected") {
          proceedBtn.textContent = "Vui lòng tắt AdBlock";
          runAdBlockGuard();
        } else {
          proceedBtn.textContent = "Phiên đã hết hạn — vui lòng tải lại trang";
          showToast("Phiên xác thực đã hết hạn. Hãy tải lại trang để lấy phiên mới!");
        }
        return;
      }

      proceedBtn.href = res.url;
      let left = Math.max(0, Number(inter.countdownSeconds || 0));
      if (left === 0) {
        proceedBtn.classList.remove("disabled");
        proceedBtn.textContent = "Đi tới " + (mirror.adProvider || "Link4m") + " →";
      } else {
        proceedBtn.textContent = "Đang mở liên kết... (" + left + "s)";
        countdownTimer = setInterval(() => {
          left -= 1;
          if (left <= 0) {
            clearInterval(countdownTimer);
            proceedBtn.classList.remove("disabled");
            proceedBtn.textContent = "Đi tới " + (mirror.adProvider || "Link4m") + " →";
          } else {
            proceedBtn.textContent = "Đang mở liên kết... (" + left + "s)";
          }
        }, 1000);
      }
    } catch (err) {
      proceedBtn.textContent = "Lỗi kết nối cổng xác thực — Thử lại";
      showToast("Không kết nối được cổng Cloudflare Worker — hãy kiểm tra mạng và thử lại!");
    }
  }

  function closeModal() {
    clearInterval(countdownTimer);
    const modal = $("adModal");
    if (modal) modal.classList.add("hidden");
  }

  /* ==========================================================================
   *  VIDEO GUIDE MODAL & LIGHTBOX
   * ========================================================================== */
  function openVideoGuide(rawUrl, title) {
    let u = String(rawUrl || "").trim();
    if (!u || /^javascript:/i.test(u)) return;
    window.open(u, "_blank", "noopener,noreferrer");
  }

  function closeVideoGuide() {
    const modal = $("videoModal");
    if (modal) modal.classList.add("hidden");
  }

  function openLightbox(src, caption) {
    const lb = $("lightboxModal");
    const img = $("lightboxImg");
    if (!lb || !img || !src) return;
    img.src = src;
    img.alt = caption;
    setText("lightboxCaption", caption);
    lb.classList.remove("hidden");
  }

  function closeLightbox() {
    const lb = $("lightboxModal");
    if (lb) lb.classList.add("hidden");
  }

  function wireEvents() {
    const copyShaBtn = $("copyShaBtn");
    if (copyShaBtn) {
      copyShaBtn.addEventListener("click", () => {
        copyText((cfg.release && cfg.release.sha256) || "", "mã SHA-256");
      });
    }

    document.querySelectorAll("[data-copy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = btn.getAttribute("data-copy") || "";
        copyText(val, "Giftcode " + val);
      });
    });

    const recheckBtn = $("recheckAdblockBtn");
    if (recheckBtn) {
      recheckBtn.addEventListener("click", async () => {
        // Reload guarantees ads.js script re-executes if user just whitelisted this site
        window.location.reload();
      });
    }

    const closeBtn = $("closeModalBtn");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);

    const modal = $("adModal");
    if (modal) {
      modal.addEventListener("click", (ev) => {
        if (ev.target === modal) closeModal();
      });
    }

    const closeVidBtn = $("closeVideoBtn");
    if (closeVidBtn) closeVidBtn.addEventListener("click", closeVideoGuide);

    const vidModal = $("videoModal");
    if (vidModal) {
      vidModal.addEventListener("click", (ev) => {
        if (ev.target === vidModal) closeVideoGuide();
      });
    }

    document.querySelectorAll("[data-lightbox-src]").forEach((card) => {
      card.addEventListener("click", () => {
        const src = card.getAttribute("data-lightbox-src") || "";
        const cap = card.getAttribute("data-lightbox-caption") || "";
        openLightbox(src, cap);
      });
    });

    const closeLbBtn = $("closeLightboxBtn");
    if (closeLbBtn) closeLbBtn.addEventListener("click", closeLightbox);

    const lbModal = $("lightboxModal");
    if (lbModal) {
      lbModal.addEventListener("click", (ev) => {
        if (ev.target === lbModal) closeLightbox();
      });
    }

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        closeModal();
        closeVideoGuide();
        closeLightbox();
      }
    });
  }

  /* ==========================================================================
   *  LIGHTWEIGHT KURAMA CHAKRA FLOATING EMBERS
   * ========================================================================== */
  function startChakraEmbers() {
    const canvas = $("chakraEmbers");
    if (!canvas) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let rafId = 0;
    const sparks = [];
    const COUNT = isUnlockPage ? 22 : 34;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }

    function spawn(randomY) {
      return {
        x: Math.random() * w,
        y: randomY ? Math.random() * h : h + 12 + Math.random() * 60,
        r: 1.4 + Math.random() * 2.8,
        vy: 0.35 + Math.random() * 0.85,
        vx: (Math.random() - 0.5) * 0.45,
        phase: Math.random() * Math.PI * 2,
        gold: Math.random() > 0.35,
      };
    }

    resize();
    for (let i = 0; i < COUNT; i++) sparks.push(spawn(true));
    window.addEventListener("resize", resize);

    function tick() {
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.y -= s.vy;
        s.phase += 0.03;
        s.x += s.vx + Math.sin(s.phase) * 0.25;

        const alpha = Math.max(0, Math.min(0.85, (s.y / h) * 0.95));
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = s.gold
          ? "rgba(255, 228, 92, " + alpha.toFixed(2) + ")"
          : "rgba(255, 118, 22, " + alpha.toFixed(2) + ")";
        ctx.shadowColor = s.gold ? "#ffe14d" : "#ff6a00";
        ctx.shadowBlur = 10;
        ctx.fillRect(-s.r, -s.r, s.r * 2, s.r * 2);
        ctx.restore();

        if (s.y < -16 || s.x < -20 || s.x > w + 20) {
          sparks[i] = spawn(false);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) window.cancelAnimationFrame(rafId);
      else rafId = window.requestAnimationFrame(tick);
    });

    rafId = window.requestAnimationFrame(tick);
  }

  window.addEventListener("pageshow", (e) => {
    const nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
    if (e.persisted || (nav && nav.type === "back_forward")) {
      window.location.reload();
    }
  });

  // Boot sequence
  hydrateReleaseInfo();
  mountAdSlot("topAdSlot", cfg.adSlots && cfg.adSlots.topBannerHtml);
  mountAdSlot("midAdSlot", cfg.adSlots && cfg.adSlots.midBannerHtml);
  renderUnlockChecklist();
  renderMirrors();
  wireEvents();
  startChakraEmbers();

  runAdBlockGuard().then((clean) => {
    if (clean) initGateSession();
  });
})();

const { chromium } = require("playwright-core");
const edge = process.env.EDGE_PATH || "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

(async () => {
  const browser = await chromium.launch({ executablePath: edge, headless: true });
  const page = await browser.newPage();
  const base = "http://127.0.0.1:8787/";
  const errors = [];
  page.on("pageerror", e => errors.push("pageerror: " + e.message));
  page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
  const clickFirst = async (sel) => { try { return await page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el || el.disabled || el.closest("[hidden]") || el.offsetParent === null) return false;
    el.click(); return true;
  }, sel); } catch (e) { return false; } };

  await page.goto(base + "index.html");
  await page.waitForTimeout(1800);
  await clickFirst("#btn-start");
  await page.waitForTimeout(400);
  await clickFirst("#guard-skip");
  await page.waitForURL(/origin\.html/, { timeout: 15000 });
  await page.waitForTimeout(900);
  for (let i = 0; i < 20; i++) { if (!await clickFirst("#beats-actions .continue-button")) break; await page.waitForTimeout(70); }
  for (let i = 0; i < 10; i++) { if (!await clickFirst("#quiz:not([hidden]) .choice")) break; await page.waitForTimeout(70); }
  await page.fill("#player-name", "测试门客");
  await clickFirst("#btn-depart");
  await page.waitForURL(/journey\.html/, { timeout: 15000 });
  await page.waitForTimeout(900);

  const sels = ["#flow .choice", "#flow .mode-option", "#flow .gate-option:not(.locked)", "#flow .continue-button"];
  let lastLen = -1, same = 0;
  for (let step = 0; step < 300; step++) {
    if (/ending\.html/.test(page.url())) break;
    let clicked = false;
    for (const s of sels) { if (await clickFirst(s)) { clicked = true; break; } }
    if (!clicked) await page.waitForTimeout(120);
    let len = 0; try { len = await page.evaluate(() => { const f = document.querySelector("#flow"); return f ? f.innerText.length : 0; }); } catch (e) { len = -1; }
    if (len === lastLen) { same++; } else { same = 0; lastLen = len; }
    if (step % 10 === 0) {
      const tail = await page.evaluate(() => { const f = document.querySelector("#flow"); return f ? f.innerText.slice(-70).replace(/\n/g, " ") : ""; });
      console.log("step", step, "len", len, "tail:", tail);
    }
    if (same > 40) { console.log("STUCK len", len); break; }
  }

  const finalUrl = page.url();
  const state = await page.evaluate(() => localStorage.getItem("shishuo-book-v1"));
  console.log("final url:", finalUrl);
  console.log("state:", state);
  if (/ending\.html/.test(finalUrl)) {
    const text = await page.textContent("body");
    console.log("ending 书成:", text.includes("书成"), "| 图鉴:", text.includes("图鉴"), "| 分享图:", text.includes("生成分享图"));
  }
  console.log("errors:", errors.length ? errors.slice(0, 10) : "none");
  await browser.close();
})().catch(e => { console.error("E2E FAIL", e.message); process.exit(1); });
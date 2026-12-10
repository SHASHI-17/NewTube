// Standalone test: end url first (unretweet -> unretweetConfirm -> retweet ->
// retweetConfirm), then the test posts one by one — all on ONE tab.
// COMPLETION GATE: each URL must fully finish (verified) before the next one;
// the run STOPS if any URL cannot be completed.
// Run: node test-undoretweet.js
import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import fs from "fs";
import path from "path";

puppeteer.use(StealthPlugin());

const BASE_USER_DATA_DIR =
  process.env.BASE_USER_DATA_DIR ||
  "C:\\Users\\venka\\AppData\\Local\\Google\\Chrome\\User Data\\Automation";

const MAIN_ACCOUNT_NAME = "meera";

// END URL first, then the test posts — all on the SAME tab
const URLS = [
  "https://x.com/am1rax/status/2099175563563049466", // end url
  "https://x.com/BlazeBinges/status/2109314958412652828",
  "https://x.com/PopCrave/status/2109359646049743271",
];

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// Clear Chrome session files to prevent tab restore (same as telesix.js)
function clearChromeSession(profileDir) {
  try {
    const sessionFiles = [
      path.join(profileDir, "Default", "Session"),
      path.join(profileDir, "Default", "Session Storage"),
      path.join(profileDir, "Default", "Current Session"),
      path.join(profileDir, "Default", "Current Tabs"),
      path.join(profileDir, "Default", "Last Session"),
      path.join(profileDir, "Default", "Last Tabs"),
    ];
    sessionFiles.forEach((file) => {
      if (fs.existsSync(file)) {
        try {
          if (fs.statSync(file).isDirectory()) {
            fs.rmSync(file, { recursive: true, force: true });
          } else {
            fs.unlinkSync(file);
          }
        } catch {}
      }
    });
  } catch {}
}

async function isLoggedIn(page) {
  try {
    return (
      (await page.$('a[aria-label="Profile"]')) ||
      (await page.$('div[data-testid="AppTabBar_Profile_Link"]')) ||
      (await page.$('div[role="feed"]'))
    );
  } catch {
    return false;
  }
}

// Return a usable page — scans tabs, CLOSES blank/chrome:// tabs, uses the
// X.com tab (or falls back to the last tab / a new one)
async function acquirePage(browser, current) {
  try {
    if (current) {
      await current.evaluate(() => 1);
      return current;
    }
  } catch {}

  const pages = await browser.pages();
  let xTab = null;
  const blankTabs = [];
  for (const p of pages) {
    try {
      const url = p.url();
      if (url.includes("x.com") || url.includes("twitter.com")) {
        xTab = p;
        break;
      }
      if (url === "about:blank" || url.includes("chrome://")) {
        blankTabs.push(p);
      }
    } catch {
      blankTabs.push(p);
    }
  }

  // Remove the blank tabs
  for (const t of blankTabs) {
    try {
      await t.close();
    } catch {}
  }

  if (xTab) {
    try {
      await xTab.bringToFront();
    } catch {}
    return xTab;
  }

  const page = pages[pages.length - 1] || (await browser.newPage());
  try {
    await page.bringToFront();
  } catch {}
  return page;
}

// Find the unretweet/retweet icon on the MAIN tweet
async function findIcon(page, which) {
  const main = (await page.$$('[role="article"], [data-testid="tweet"]'))[0];
  if (!main) return null;
  return (
    (await main.$(`div[data-testid="${which}"]`)) ||
    (await main.$(`button[data-testid="${which}"]`))
  );
}

async function clickIcon(page, icon) {
  try {
    await icon.click();
    return true;
  } catch {}
  try {
    const box = await icon.boundingBox();
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      return true;
    }
  } catch {}
  return false;
}

// The visible confirm item of the OPEN menu (testid + exact click coords)
async function getVisibleMenuItem(page) {
  return page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('div[role="menuitem"]'));
    const vis = items.find((el) => {
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.width > 0;
    });
    if (!vis) return null;
    const r = vis.getBoundingClientRect();
    return {
      testid: vis.getAttribute("data-testid"),
      x: r.x + r.width / 2,
      y: r.y + r.height / 2,
    };
  });
}

// Poll until the given button appears/disappears on the main tweet
async function waitForBtn(page, testid, want, timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await page.evaluate((t) => {
      const a = document.querySelector('[data-testid="tweet"], [role="article"]');
      return !!(a && a.querySelector(`[data-testid="${t}"]`));
    }, testid);
    if (ok === want) return true;
    await sleep(500);
  }
  return false;
}

// One URL, full completion, verified — the proven recipe from debug runs:
// click icon → wait 1s → click the VISIBLE menu item at its coords → verify flip.
async function undoAndRetweet(page, label) {
  await page.waitForSelector('[data-testid="tweet"], [role="article"]', {
    timeout: 20000,
  });
  await sleep(3000);

  // ---------- STEP 1: UNRETWEET (if retweeted) ----------
  const unretweetBtn = await findIcon(page, "unretweet");
  if (unretweetBtn) {
    if (!(await clickIcon(page, unretweetBtn)))
      throw new Error("could not click unretweet icon");
    await sleep(1000);

    const item = await getVisibleMenuItem(page);
    if (!item) throw new Error("undo menu did not open");
    console.log(`   menu opened → ${item.testid} — clicking`);
    await page.mouse.click(item.x, item.y);

    // GATE: the retweet button MUST come back, or this URL is not done
    if (!(await waitForBtn(page, "retweet", true, 10000))) {
      throw new Error("unretweet did not take effect");
    }
    console.log(`↩️ ${label}: unretweeted ✔`);
    await sleep(1500);
  } else {
    console.log(`   not retweeted yet — will repost directly`);
  }

  // ---------- STEP 2: RETWEET ----------
  let retweetBtn = null;
  for (let i = 0; i < 20 && !retweetBtn; i++) {
    retweetBtn = await findIcon(page, "retweet");
    if (!retweetBtn) await sleep(500);
  }
  if (!retweetBtn) throw new Error("retweet icon not found");

  if (!(await clickIcon(page, retweetBtn)))
    throw new Error("could not click retweet icon");
  await sleep(1000);

  const item = await getVisibleMenuItem(page);
  if (!item) throw new Error("repost menu did not open");
  console.log(`   menu opened → ${item.testid} — clicking`);
  await page.mouse.click(item.x, item.y);

  // GATE: the unretweet button MUST appear, or this URL is not done
  if (!(await waitForBtn(page, "unretweet", true, 10000))) {
    throw new Error("repost did not take effect");
  }

  console.log(`🔁 ${label}: unretweeted + retweeted ✔ (back on top)`);
  return true;
}

(async () => {
  const profileDir = path.join(
    BASE_USER_DATA_DIR,
    `Account_${MAIN_ACCOUNT_NAME}`,
  );

  // Clean the tabs first (same as telesix)
  clearChromeSession(profileDir);

  console.log(`🚀 Testing as @${MAIN_ACCOUNT_NAME}`);

  const browser = await puppeteer.launch({
    headless: false,
    userDataDir: profileDir,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-blink-features=AutomationControlled",
      "--window-size=960,1080",
      "--window-position=0,0",
      "--hide-crash-restore-bubble",
      "--disable-session-crashed-bubble",
      "--mute-audio",
      "--no-first-run",
      "--no-default-browser-check",
    ],
    defaultViewport: { width: 960, height: 1080 },
  });

  try {
    // ONE tab for everything
    let page = await acquirePage(browser, null);

    // Go to home first
    await page.goto("https://x.com/home", {
      waitUntil: "networkidle2",
      timeout: 80000,
    });
    await sleep(2000);

    if (!(await isLoggedIn(page))) {
      console.log(
        `⚠️ @${MAIN_ACCOUNT_NAME} not logged in — log in manually in the opened window...`,
      );
      let attempts = 0;
      while (!(await isLoggedIn(page)) && attempts < 20) {
        attempts++;
        console.log(`⏳ Waiting for login... (${attempts}/20)`);
        await sleep(30000);
      }
      if (!(await isLoggedIn(page))) {
        console.log(`❌ Still not logged in — aborting test.`);
        return;
      }
    }
    console.log(`✅ @${MAIN_ACCOUNT_NAME} is logged in\n`);

    let done = 0;
    let aborted = false;

    for (let i = 0; i < URLS.length; i++) {
      const url = URLS[i];
      const label =
        i === 0 ? "end url" : `post ${i} (${url.split("/status/")[1]})`;
      console.log(`\n📍 [${i + 1}/${URLS.length}] ${label}: ${url}`);

      let ok = false;
      try {
        page = await acquirePage(browser, page);
        await page.goto(url, { waitUntil: "networkidle2", timeout: 60000 });
        ok = await undoAndRetweet(page, label);
      } catch (e) {
        if (/detached|target closed|session closed|connection closed/i.test(e.message)) {
          console.log(`♻️ Tab was lost — recovering...`);
          try {
            page = await acquirePage(browser, page);
            await page.goto(url, { waitUntil: "networkidle2", timeout: 60000 });
            ok = await undoAndRetweet(page, label);
          } catch (e2) {
            console.log(`❌ ${label}: ${e2.message}`);
          }
        } else {
          console.log(`❌ ${label}: ${e.message}`);
        }
      }

      if (!ok) {
        // COMPLETION GATE: this URL is not done — do NOT continue to the next
        console.log(
          `\n🛑 ${label} NOT completed — stopping here (end url must be done first, next URL can wait).`,
        );
        aborted = true;
        break;
      }

      done++;
      await sleep(1500 + Math.floor(Math.random() * 1000));
    }

    console.log(`\n================ TEST RESULT ================`);
    console.log(
      aborted
        ? `🛑 Stopped after ${done} completed (a URL did not finish)`
        : `✅ All ${done}/${URLS.length} fully completed`
    );
    console.log(`=============================================`);
  } finally {
    try {
      await browser.close();
    } catch {}
  }
})();

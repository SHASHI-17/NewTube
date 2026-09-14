import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import fs from "fs";
import path from "path";
import TelegramBot from "node-telegram-bot-api";

// 🧩 Enable stealth plugin to bypass bot detection
puppeteer.use(StealthPlugin());

// ================== CONFIG ==================
const BASE_USER_DATA_DIR =
  process.env.BASE_USER_DATA_DIR ||
  "C:\\Users\\venka\\AppData\\Local\\Google\\Chrome\\User Data\\Automation";

const ACCOUNT_NAMES = [
  "hoshi",
  "aku",
  "maria",
  "pagal",
  "yuki",
  "nayra",
  "xoya",
  "zeni",
  "maira",
  "lila",
  "ara",
  "water1",
  "water2",
  "water3",
  "fire1",
  "fire2",
  "fire3",
  // "adore",
  // "orange",
  "bluemoon",
  // "karna",
  // "hibye",
  "inyvix",
];

const HEADLESS = false;
const SLEEP_MS = 1500;
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// Escape all MarkdownV2 special characters
function escMd(text) {
  return String(text).replace(/[_*[\]()~`>#+\-=|{}.!\\]/g, "\\$&");
}

// Telegram Configuration
const TELEGRAM_BOT_TOKEN = "8992169863:AAHCY267ygrIv0bPQeYs5Ks8YnDux-CKYL8";
const AUTHORIZED_CHAT_IDS = [
  "1991164194",
  "1956483216",
  "8749929962",
  "6961012476",
  "933813861",
];

if (!TELEGRAM_BOT_TOKEN) {
  console.error("❌ TELEGRAM_BOT_TOKEN not configured");
  process.exit(1);
}

if (!AUTHORIZED_CHAT_IDS || AUTHORIZED_CHAT_IDS.length === 0) {
  console.error("❌ AUTHORIZED_CHAT_IDS not configured");
  process.exit(1);
}

// ================== TELEGRAM BOT SETUP ==================
const bot = new TelegramBot(TELEGRAM_BOT_TOKEN, { polling: true });

// ================== GLOBAL ERROR HANDLERS ==================
process.on("uncaughtException", (err) => {
  console.error("❌ Uncaught Exception:", err.message);
  console.error("Stack:", err.stack);
  // Don't exit - keep the bot running
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("❌ Unhandled Rejection at:", promise, "reason:", reason);
  // Don't exit - keep the bot running
});

// ================== ANTI-DETECTION CONFIG ==================
const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0",
];

const VIEWPORT_SIZES = [
  { width: 1920, height: 1080 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
  { width: 1280, height: 720 },
  { width: 1600, height: 900 },
];

function getAccountFingerprint(accountIndex) {
  const seed = accountIndex * 9301 + 49297;
  const uaIndex = seed % USER_AGENTS.length;
  const vpIndex = (seed * 7) % VIEWPORT_SIZES.length;
  return {
    userAgent: USER_AGENTS[uaIndex],
    viewport: VIEWPORT_SIZES[vpIndex],
  };
}

function sleepWithJitter(ms, accountIndex) {
  const seed = accountIndex * 7919;
  const jitter = ((seed % 40) - 20) / 100;
  const actualMs = Math.floor(ms * (1 + jitter));
  return sleep(actualMs);
}

// ================== STATE MANAGEMENT ==================
let processingState = {
  isProcessing: false,
  currentJob: null,
  currentChatId: null,
  startTime: null,
};

// Job queue system for multiple users
let jobQueue = [];
let isQueueProcessing = false;

// Per-user cancellation tracking
let userCancellations = {};

// Interactive collection sessions (chatId -> { targets: [{input, handle, url}], awaitingConfirm })
let collectSessions = {};

// ================== HELPER FUNCTIONS ==================
function getProfileDir(name) {
  const dir = path.join(BASE_USER_DATA_DIR, `Account_${name}`);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function clearChromeSession(profileDir) {
  try {
    const sessionFiles = [
      path.join(profileDir, "Default", "Session"),
      path.join(profileDir, "Default", "Session Storage"),
      path.join(profileDir, "Default", "Current Session"),
      path.join(profileDir, "Default", "Current Tabs"),
      path.join(profileDir, "Default", "Last Session"),
      path.join(profileDir, "Default", "Last Tabs"),
      // ❌ REMOVED: Preferences - this preserves user settings like data saver!
    ];

    sessionFiles.forEach((file) => {
      if (fs.existsSync(file)) {
        try {
          if (fs.statSync(file).isDirectory()) {
            fs.rmSync(file, { recursive: true, force: true });
          } else {
            fs.unlinkSync(file);
          }
        } catch (e) {
          // Ignore errors
        }
      }
    });

    for (let i = 1; i <= 5; i++) {
      const profilePath = path.join(profileDir, `Profile ${i}`);
      sessionFiles.forEach((file) => {
        const profileFile = file.replace("Default", `Profile ${i}`);
        if (fs.existsSync(profileFile)) {
          try {
            if (fs.statSync(profileFile).isDirectory()) {
              fs.rmSync(profileFile, { recursive: true, force: true });
            } else {
              fs.unlinkSync(profileFile);
            }
          } catch (e) {
            // Ignore errors
          }
        }
      });
    }
  } catch (err) {
    console.log("⚠️ Could not clear session files:", err.message);
  }
}

async function isLoggedIn(page) {
  try {
    return (
      (await page.$('a[aria-label="Profile"]')) ||
      (await page.$('div[data-testid="AppTabBar_Profile_Link"]')) ||
      (await page.$('div[role="feed"]'))
    );
  } catch (error) {
    if (error?.message?.includes("timed out")) {
      return false;
    }
    return false;
  }
}

// ================== TARGET PARSING (links & usernames) ==================
const NON_PROFILE_PATHS = new Set([
  "home",
  "explore",
  "notifications",
  "messages",
  "i",
  "settings",
  "search",
  "intent",
  "compose",
  "bookmarks",
  "hashtag",
]);

// Words that finish collecting (user said "no" / "done")
const FINISH_WORDS = new Set([
  "done",
  "no",
  "that's it",
  "thats it",
  "finish",
  "finished",
  "thats all",
  "that's all",
  "ok",
  "okay",
  "go",
  "start",
]);

// Normalize a single input (link, @handle, or bare handle) into a target.
// Returns { handle, url } or null if unrecognizable.
function normalizeTarget(input) {
  if (!input) return null;
  let s = String(input).trim();

  // Full x.com/twitter.com link (possibly with @ after slash, query params / extra path)
  const linkMatch = s.match(
    /^(?:https?:\/\/)?(?:www\.)?(?:x\.com|twitter\.com)\/@?([A-Za-z0-9_]{1,15})(?:[/?#].*)?$/i,
  );
  if (linkMatch) {
    const handle = linkMatch[1];
    if (NON_PROFILE_PATHS.has(handle.toLowerCase())) return null;
    return { handle, url: `https://x.com/${handle}` };
  }

  // Strip leading @ for plain handles
  s = s.replace(/^@+/, "");

  // Bare username
  if (/^[A-Za-z0-9_]{1,15}$/.test(s)) {
    if (NON_PROFILE_PATHS.has(s.toLowerCase())) return null;
    return { handle: s, url: `https://x.com/${s}` };
  }

  return null;
}

// Split a whole message into targets (spaces / newlines / commas all fine).
// Returns { targets: [], invalid: [] } — targets are { handle, url }.
function parseTargetsFromText(text) {
  const tokens = String(text || "")
    .split(/[\s,;]+/)
    .filter(Boolean);

  const targets = [];
  const invalid = [];

  for (const token of tokens) {
    const target = normalizeTarget(token);
    if (target) {
      targets.push(target);
      console.log(`🧹 Target normalized: ${token} → ${target.url}`);
    } else if (token.length > 1 && !/^\d+$/.test(token)) {
      // Ignore pure numbers / single chars quietly, flag the rest
      invalid.push(token);
    }
  }

  return { targets, invalid };
}

function isCancelledFor(chatId) {
  return userCancellations[chatId] && userCancellations[chatId].cancelled;
}

// ================== COLLECTION SESSION HELPERS ==================
function getSession(chatId) {
  return collectSessions[chatId];
}

function startSession(chatId) {
  collectSessions[chatId] = { targets: [], awaitingConfirm: false };
  return collectSessions[chatId];
}

function endSession(chatId) {
  delete collectSessions[chatId];
}

// Add targets to a session, skipping duplicates. Returns added + duplicate handles.
function addTargetsToSession(session, newTargets) {
  const existing = new Set(session.targets.map((t) => t.handle.toLowerCase()));
  const added = [];
  const duplicates = [];

  for (const t of newTargets) {
    const key = t.handle.toLowerCase();
    if (existing.has(key)) {
      duplicates.push(t.handle);
    } else {
      existing.add(key);
      session.targets.push(t);
      added.push(t.handle);
    }
  }

  return { added, duplicates };
}

function sessionTargetList(session, limit = 40) {
  const handles = session.targets.map((t) => `@${escMd(t.handle)}`);
  const shown = handles.slice(0, limit).join(", ");
  const remaining = handles.length - Math.min(handles.length, limit);
  return remaining > 0 ? `${shown} … \\(\\+${remaining} more\\)` : shown;
}

// Show the collected list and ask for confirmation before starting
async function askForConfirmation(chatId, session) {
  session.awaitingConfirm = true;
  await bot.sendMessage(
    chatId,
    `✨ *Ready to follow — ${escMd(session.targets.length)} target${session.targets.length === 1 ? "" : "s"}*\n\n` +
      `${sessionTargetList(session)}\n\n` +
      `👥 ${escMd(ACCOUNT_NAMES.length)} accounts × 🎯 ${escMd(session.targets.length)} targets`,
    {
      parse_mode: "MarkdownV2",
      ...collectKeyboard(session),
    },
  );
}

// Compact action bar attached to every receipt — each button gets its own
// full-width row so they render bigger and cleaner in Telegram
function collectKeyboard(session) {
  return {
    reply_markup: {
      inline_keyboard: [
        [
          {
            text: `🚀 Follow (${session.targets.length})`,
            callback_data: "confirm_start",
          },
        ],
        [{ text: "➕ Add", callback_data: "add_more" }],
        [{ text: "✖️ Cancel", callback_data: "cancel_collect" }],
      ],
    },
  };
}

// Receipt after adding targets: what was added + running total + action bar
async function sendCollectionReceipt(
  chatId,
  session,
  { added, duplicates, invalid },
) {
  let receipt = "";

  if (added.length > 0) {
    receipt += `✨ Added: ${added.map((h) => `@${escMd(h)}`).join(", ")}\n`;
  }
  if (duplicates.length > 0 && added.length === 0) {
    receipt += `♻️ No new targets — set unchanged\n`;
  }
  if (duplicates.length > 0) {
    receipt += `♻️ Merged duplicates: ${duplicates.map((h) => `@${escMd(h)}`).join(", ")}\n`;
  }
  if (invalid.length > 0) {
    receipt += `🗑 Ignored: ${invalid.map((v) => escMd(v)).join(", ")}\n`;
  }

  receipt += `\n📦 *Set: ${escMd(session.targets.length)} target${session.targets.length === 1 ? "" : "s"}*`;

  await bot.sendMessage(chatId, receipt, {
    parse_mode: "MarkdownV2",
    ...collectKeyboard(session),
  });
}

// ================== FOLLOW CORE ==================
// Detect the follow-button state on the currently open profile page.
async function getFollowState(page) {
  try {
    return await page.evaluate(() => {
      const getTestId = (suffix) => {
        const el = document.querySelector(`[data-testid$="${suffix}"]`);
        return el ? el.getAttribute("data-testid") : null;
      };

      // Follow button testid looks like "<userId>-follow"
      const followId = getTestId("-follow");
      const unfollowId = getTestId("-unfollow");
      const pendingId = getTestId("-pending");
      const cancelId = getTestId("-cancel");
      const editProfile = !!document.querySelector(
        '[data-testid="editProfileButton"]',
      );

      let handle = null;
      const userLink = document.querySelector(
        'div[data-testid="UserName"] a[href^="/"]',
      );
      if (userLink) {
        handle = userLink.getAttribute("href").split("/").filter(Boolean)[0];
      }

      return {
        followId,
        unfollowId,
        pendingId,
        cancelId,
        editProfile,
        handle,
      };
    });
  } catch (error) {
    return null;
  }
}

// Open one profile URL with the given account and click its follow button.
async function followOneProfile(page, profileName, accountIndex, targetUrl) {
  let handleLabel = targetUrl;

  try {
    await page.goto(targetUrl, {
      waitUntil: "networkidle2",
      timeout: 60000,
    });
    await sleepWithJitter(2500, accountIndex);

    // Wait for the profile header (follow button or edit profile) to render
    for (let attempt = 1; attempt <= 5; attempt++) {
      const state = await getFollowState(page);
      const hasAnyButton =
        state &&
        (state.followId ||
          state.unfollowId ||
          state.pendingId ||
          state.cancelId ||
          state.editProfile);
      if (hasAnyButton) break;
      if (attempt < 5) await sleep(1500);
    }

    const state = await getFollowState(page);

    if (!state) {
      return { status: "failed", reason: "profile did not load" };
    }

    if (state.handle) {
      handleLabel = `@${state.handle}`;
    }

    // Tweak: own profile — edit button (or no follow-type button at all) → simply skip
    if (state.editProfile) {
      console.log(
        `⏭️ ${profileName}: ${handleLabel} is own profile — skipping.`,
      );
      return { status: "skipped", reason: "own profile" };
    }
    if (
      !state.followId &&
      !state.unfollowId &&
      !state.pendingId &&
      !state.cancelId
    ) {
      console.log(
        `⏭️ ${profileName}: ${handleLabel} has no follow button — skipping.`,
      );
      return {
        status: "skipped",
        reason: "no follow button (own/unavailable)",
      };
    }

    // Already following / request pending — nothing to do
    if (state.unfollowId) {
      console.log(
        `⏭️ ${profileName}: already following ${handleLabel} — skipping.`,
      );
      return { status: "skipped", reason: "already following" };
    }
    if (state.pendingId || state.cancelId) {
      console.log(
        `⏭️ ${profileName}: follow request already pending for ${handleLabel} — skipping.`,
      );
      return { status: "skipped", reason: "request pending" };
    }

    if (!state.followId) {
      return { status: "failed", reason: "follow button not found" };
    }

    // Click the follow button: [data-testid="<id>-follow"]
    const followBtn = await page.$(`[data-testid="${state.followId}"]`);
    if (!followBtn) {
      return { status: "failed", reason: "follow button disappeared" };
    }

    try {
      await followBtn.scrollIntoViewIfNeeded();
    } catch (e) {
      // Not critical — button may already be in view
    }
    await sleep(300);
    await followBtn.click();

    // Verify the click took effect (button flips to unfollow/pending)
    let verified = false;
    for (let attempt = 1; attempt <= 5 && !verified; attempt++) {
      await sleep(1000);
      const after = await getFollowState(page);
      verified = !!(
        after &&
        (after.unfollowId || after.pendingId || after.cancelId)
      );
    }

    if (verified) {
      console.log(
        `✅ ${profileName} followed ${handleLabel} (${state.followId})`,
      );
      return { status: "followed", reason: handleLabel };
    }

    // Re-check current state — may have already been followed mid-click
    const after = await getFollowState(page);
    if (after && (after.unfollowId || after.pendingId)) {
      console.log(`✅ ${profileName} followed ${handleLabel}`);
      return { status: "followed", reason: handleLabel };
    }

    console.log(
      `⚠️ ${profileName}: follow did not register for ${handleLabel}`,
    );
    return { status: "failed", reason: "follow did not register" };
  } catch (error) {
    if (
      error?.message?.includes("timed out") ||
      error?.message?.includes("net::")
    ) {
      return { status: "failed", reason: "navigation/timeout error" };
    }
    return { status: "failed", reason: error.message };
  }
}

// ================== MAIN PROCESSING FUNCTION ==================
async function processProfile(
  profileDir,
  profileName,
  accountIndex,
  batchSlot,
  targetUrls,
  chatId,
) {
  // Check per-user cancellation before launching browser
  if (isCancelledFor(chatId)) {
    console.log(`❌ User ${chatId} cancelled before launching ${profileName}`);
    return {
      name: profileName,
      success: false,
      reason: "Cancelled",
      results: [],
    };
  }

  clearChromeSession(profileDir);
  const fingerprint = getAccountFingerprint(accountIndex);

  const WINDOW_WIDTH = 960;
  const WINDOW_HEIGHT = 1080;
  const posX = (batchSlot % 2) * WINDOW_WIDTH;
  const posY = Math.floor(batchSlot / 2) * WINDOW_HEIGHT;

  console.log(`\n🚀 Launching Chrome for: ${profileName}`);
  console.log(`   ├─ UA: ${fingerprint.userAgent.substring(0, 50)}...`);
  console.log(`   └─ Position: [${posX}, ${posY}] (Slot ${batchSlot})`);

  const browser = await puppeteer.launch({
    headless: HEADLESS,
    userDataDir: profileDir,
    protocolTimeout: 120000,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-blink-features=AutomationControlled",
      "--disable-infobars",
      `--window-size=${WINDOW_WIDTH},${WINDOW_HEIGHT}`,
      `--window-position=${posX},${posY}`,
      "--mute-audio",
      "--no-first-run",
      "--no-default-browser-check",
    ],
    defaultViewport: { width: WINDOW_WIDTH, height: WINDOW_HEIGHT },
  });

  try {
    if (isCancelledFor(chatId)) {
      console.log(`❌ User ${chatId} cancelled after launching ${profileName}`);
      await browser.close();
      return {
        name: profileName,
        success: false,
        reason: "Cancelled",
        results: [],
      };
    }

    // Give Chrome time to fully launch and restore tabs
    console.log(`⏳ Waiting for Chrome to fully launch...`);
    await sleep(2000);

    // Check for X.com tabs with retry mechanism (stability fix)
    console.log(`🔍 Checking for restored X.com tabs...`);

    let xTab = null;
    let pages = [];
    let retries = 0;
    const maxRetries = 4;

    while (retries < maxRetries && !xTab) {
      try {
        pages = await browser.pages();
        let blankTabs = [];

        for (let i = 0; i < pages.length; i++) {
          try {
            const url = pages[i].url();
            if (url.includes("x.com") || url.includes("twitter.com")) {
              xTab = pages[i];
              console.log(
                `✅ Found X.com tab on attempt ${retries + 1}/${maxRetries}`,
              );
              break;
            } else if (url === "about:blank" || url.includes("chrome://")) {
              blankTabs.push(pages[i]);
            }
          } catch (e) {
            blankTabs.push(pages[i]);
          }
        }

        if (xTab) {
          for (const tab of blankTabs) {
            try {
              await tab.close();
            } catch (e) {
              // Ignore errors closing tabs
            }
          }
          break;
        }

        retries++;
        if (retries < maxRetries) {
          console.log(
            `⏳ No X.com tab found yet, retrying in 1s... (${retries}/${maxRetries})`,
          );
          await sleep(1000);
        }
      } catch (error) {
        console.log(`⚠️ Error checking pages: ${error.message}, retrying...`);
        retries++;
        await sleep(1000);
      }
    }

    let page;
    if (xTab) {
      console.log(`✅ Using restored X.com tab`);
      page = xTab;
    } else {
      console.log(`⚠️ No X.com tab found after ${maxRetries} retries`);
      pages = await browser.pages();
      page = pages[0] || (await browser.newPage());
      await page.goto("https://x.com/home", {
        waitUntil: "networkidle2",
        timeout: 60000,
      });
      console.log(`✅ Successfully navigated to X.com`);
    }

    try {
      await page.bringToFront();
      await sleep(300);
    } catch (e) {
      console.log(`⚠️ Could not bring tab to front: ${e.message}`);
      try {
        page = await browser.newPage();
        console.log(`✅ Created new page instead`);
      } catch (newPageError) {
        console.log(`⚠️ Could not create new page: ${newPageError.message}`);
      }
    }

    // Verify page is still valid before proceeding
    try {
      const currentUrl = page.url();
      console.log(`🔍 Current tab URL: ${currentUrl}`);
      if (currentUrl === "about:blank" || currentUrl.includes("chrome://")) {
        if (xTab) {
          page = xTab;
          await page.bringToFront();
          await sleep(200);
        } else {
          await page.goto("https://x.com/home", {
            waitUntil: "networkidle2",
            timeout: 60000,
          });
        }
      }
    } catch (urlError) {
      console.log(
        `⚠️ Could not get page URL: ${urlError.message}, page might be closed`,
      );
      try {
        page = await browser.newPage();
      } catch (newPageError) {
        throw new Error("Cannot get a valid page to work with");
      }
    }

    await page.setUserAgent(fingerprint.userAgent);

    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, "webdriver", {
        get: () => undefined,
      });
      window.chrome = {
        runtime: {},
        loadTimes: function () {},
        csi: function () {},
        app: {},
      };
      const originalQuery = window.navigator.permissions.query;
      window.navigator.permissions.query = (parameters) =>
        parameters.name === "notifications"
          ? Promise.resolve({ state: "granted" })
          : originalQuery(parameters);
      Object.defineProperty(navigator, "plugins", {
        get: () => [1, 2, 3, 4, 5],
      });
      Object.defineProperty(navigator, "languages", {
        get: () => ["en-US", "en"],
      });
    });

    await page.goto("https://x.com/home", {
      waitUntil: "networkidle2",
      timeout: 80000,
    });

    console.log(`⏳ ${profileName} waiting for page to fully load...`);
    await sleepWithJitter(SLEEP_MS, accountIndex);

    // Wait for loading spinners to disappear
    try {
      await page.waitForFunction(
        () => {
          const spinners = document.querySelectorAll(
            '[role="progressbar"], svg[aria-label="Loading"], [data-testid="loading"]',
          );
          return spinners.length === 0 || !spinners[0]?.isConnected;
        },
        { timeout: 10000 },
      );
      console.log(`✅ ${profileName} loading spinners gone`);
    } catch (e) {
      console.log(
        `⚠️ ${profileName} no spinners detected or timeout - continuing`,
      );
    }

    await sleepWithJitter(2000, accountIndex);

    // Check login status with retry logic
    let loggedIn = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      loggedIn = await isLoggedIn(page);
      if (loggedIn) {
        console.log(
          `✅ ${profileName} login check passed on attempt ${attempt}`,
        );
        break;
      }
      if (attempt < 3) {
        console.log(
          `⚠️ ${profileName} login check attempt ${attempt} failed, waiting...`,
        );
        await sleepWithJitter(2000, accountIndex);
      }
    }

    if (!loggedIn) {
      console.log(`⚠️ ${profileName} is NOT logged in. Skipping account.`);
      return {
        name: profileName,
        success: false,
        reason: "Not logged in",
        results: [],
      };
    }

    console.log(
      `✅ ${profileName} is logged in — following ${targetUrls.length} profile(s)...`,
    );

    // Follow each target profile one by one, in this single browser session
    const results = [];
    for (let i = 0; i < targetUrls.length; i++) {
      if (isCancelledFor(chatId)) {
        console.log(`❌ ${profileName}: job cancelled — stopping link loop.`);
        results.push(
          ...targetUrls.slice(i).map((url) => ({
            url,
            status: "skipped",
            reason: "cancelled",
          })),
        );
        break;
      }

      console.log(
        `\n➕ ${profileName}: following link ${i + 1}/${targetUrls.length}: ${targetUrls[i]}`,
      );
      const result = await followOneProfile(
        page,
        profileName,
        accountIndex,
        targetUrls[i],
      );
      results.push({ url: targetUrls[i], ...result });

      // Human-like pause between follows (skip pause after last link)
      if (i < targetUrls.length - 1) {
        await sleepWithJitter(SLEEP_MS + 500, accountIndex);
      }
    }

    return { name: profileName, success: true, results };
  } catch (error) {
    console.error(
      `🔥 Error in processProfile for ${profileName}:`,
      error.message,
    );
    return {
      name: profileName,
      success: false,
      reason: error.message,
      results: [],
    };
  } finally {
    try {
      await browser.close();
      console.log(`🔒 Browser closed for ${profileName}`);
    } catch (e) {
      // Ignore close errors
    }
  }
}

// ================== JOB PROCESSING ==================
async function processJob(targetUrls, chatId) {
  const isCurrentlyProcessing =
    isQueueProcessing || processingState.isProcessing;

  if (isCurrentlyProcessing) {
    jobQueue.push({ targetUrls, chatId, timestamp: new Date() });
    console.log(`📝 Job queued. Queue length: ${jobQueue.length}`);
    await bot.sendMessage(
      chatId,
      `📝 JOB QUEUED\n\nYour job will be processed after the current one completes.\nPosition in queue: ${jobQueue.length}\n\n⏳ Please wait...`,
    );
  } else {
    console.log(`🚀 Starting job immediately (no queue)`);
    jobQueue.push({ targetUrls, chatId, timestamp: new Date() });
    processQueue();
  }
}

async function processQueue() {
  if (isQueueProcessing || jobQueue.length === 0) return;

  isQueueProcessing = true;
  console.log(`🚀 Starting queue processing. Jobs: ${jobQueue.length}`);

  while (jobQueue.length > 0) {
    const job = jobQueue.shift();
    console.log(`📋 Processing job for user ${job.chatId}`);

    processingState.isProcessing = true;
    processingState.currentJob = { urls: job.targetUrls };
    processingState.currentChatId = job.chatId;
    processingState.startTime = new Date();

    try {
      const targetList = job.targetUrls
        .slice(0, 20)
        .map((u) => `@${escMd(u.split("/").pop())}`)
        .join(", ");
      const extra =
        job.targetUrls.length > 20
          ? ` … \\+${escMd(job.targetUrls.length - 20)} more`
          : "";

      await bot.sendMessage(
        job.chatId,
        `🚀 *Job started*\n\n🎯 ${escMd(job.targetUrls.length)} targets · 👥 ${escMd(ACCOUNT_NAMES.length)} accounts\n\n${targetList}${extra}\n\n⏱ ${escMd(processingState.startTime.toLocaleTimeString())}`,
        { parse_mode: "MarkdownV2" },
      );

      // Process accounts in parallel batches of 2
      const CONCURRENCY = 2;
      const allResults = [];

      for (let i = 0; i < ACCOUNT_NAMES.length; i += CONCURRENCY) {
        if (isCancelledFor(job.chatId)) {
          console.log(`❌ Job was cancelled for user ${job.chatId}`);
          break;
        }

        const batch = ACCOUNT_NAMES.slice(i, i + CONCURRENCY);
        console.log(`\n🔄 Processing batch: ${batch.join(", ")}`);

        const batchResults = await Promise.all(
          batch.map(async (name, batchIndex) => {
            const accountIndex = i + batchIndex;
            const dir = getProfileDir(name);
            return await processProfile(
              dir,
              name,
              accountIndex,
              batchIndex,
              job.targetUrls,
              job.chatId,
            );
          }),
        );

        allResults.push(...batchResults);

        if (isCancelledFor(job.chatId)) {
          try {
            await bot.sendMessage(job.chatId, "✅ Job cancelled.", {
              reply_markup: {
                inline_keyboard: [
                  [{ text: "✨ New job", callback_data: "start_new" }],
                ],
              },
            });
          } catch (error) {
            console.error(
              "Could not send cancellation message:",
              error.message,
            );
          }
          break;
        }

        // Only send batch update if there are issues (reduce Telegram spam)
        const hasFailures = batchResults.some((r) => !r.success);
        if (hasFailures) {
          const batchSummary = batchResults
            .map((r) => (r.success ? `✅${r.name}` : `❌${r.name}`))
            .join(", ");
          await bot.sendMessage(
            job.chatId,
            `📦 Batch complete: ${batchSummary}`,
          );
        }
      }

      if (isCancelledFor(job.chatId)) {
        continue; // Skip summary, move to next queued job
      }

      // ================== FINAL SUMMARY ==================
      const endTime = new Date();
      const duration = Math.round((endTime - processingState.startTime) / 1000);

      // Aggregate totals + per-target counts across all accounts
      let totalFollowed = 0;
      let totalSkipped = 0;
      let totalFailed = 0;
      const perTarget = {}; // url -> {followed, skipped, failed, accounts}

      for (const url of job.targetUrls) {
        perTarget[url] = { followed: 0, skipped: 0, failed: 0, accounts: [] };
      }

      for (const r of allResults) {
        if (!r.success) continue;
        for (const res of r.results) {
          const bucket =
            perTarget[res.url] ||
            (perTarget[res.url] = {
              followed: 0,
              skipped: 0,
              failed: 0,
              accounts: [],
            });
          if (res.status === "followed") {
            bucket.followed++;
            totalFollowed++;
            bucket.accounts.push(r.name);
          } else if (res.status === "skipped") {
            bucket.skipped++;
            totalSkipped++;
          } else {
            bucket.failed++;
            totalFailed++;
          }
        }
      }

      let summaryMessage = `🏁 *Follow job complete*\n\n`;
      summaryMessage += `🎯 ${escMd(job.targetUrls.length)} targets · 👥 ${escMd(allResults.length)}/${escMd(ACCOUNT_NAMES.length)} accounts · ⏱ ${escMd(duration)}s\n\n`;
      summaryMessage += `📈 Follows: *${escMd(totalFollowed)}* · ♻️ Skipped: ${escMd(totalSkipped)} · ⚠️ Failed: ${escMd(totalFailed)}\n`;

      summaryMessage += `\n━━━━━━━━━━━━━━━━━━\n🎯 *Per target*\n`;
      for (const [url, t] of Object.entries(perTarget)) {
        summaryMessage += `@${escMd(url.split("/").pop())} — ✅ ${escMd(t.followed)}`;
        if (t.skipped > 0) summaryMessage += ` · ♻️ ${escMd(t.skipped)}`;
        if (t.failed > 0) summaryMessage += ` · ⚠️ ${escMd(t.failed)}`;
        summaryMessage += `\n`;
      }

      summaryMessage += `\n━━━━━━━━━━━━━━━━━━\n👤 *Per account*\n`;
      const iconFor = (status) =>
        status === "followed" ? "✅" : status === "skipped" ? "⏭️" : "❌";

      for (const r of allResults) {
        if (!r.success) {
          summaryMessage += `❌ *${escMd(r.name)}*: ${escMd(r.reason)}\n`;
          continue;
        }

        const followed = r.results.filter(
          (x) => x.status === "followed",
        ).length;
        const skipped = r.results.filter((x) => x.status === "skipped").length;
        const failed = r.results.filter((x) => x.status === "failed").length;

        summaryMessage += `👤 *${escMd(r.name)}* — ✅${escMd(followed)} ⏭️${escMd(skipped)} ❌${escMd(failed)}\n`;

        // Per-link detail only where something was skipped or failed
        const details = r.results
          .filter((x) => x.status !== "followed")
          .map(
            (x) =>
              `   ${iconFor(x.status)} ${escMd(x.url)} — ${escMd(x.reason)}`,
          );
        if (details.length > 0) {
          summaryMessage += details.join("\n") + "\n";
        }
      }

      await bot.sendMessage(job.chatId, summaryMessage, {
        parse_mode: "MarkdownV2",
        reply_markup: {
          inline_keyboard: [
            [{ text: "✨ New job", callback_data: "start_new" }],
          ],
        },
      });
    } catch (error) {
      await bot.sendMessage(job.chatId, `🔥 CRITICAL ERROR: ${error.message}`);
    } finally {
      processingState.isProcessing = false;
      processingState.currentJob = null;
      processingState.currentChatId = null;

      if (userCancellations[job.chatId]) {
        delete userCancellations[job.chatId];
      }

      console.log(
        `✅ Job completed for user ${job.chatId}. Remaining jobs: ${jobQueue.length}`,
      );
    }
  }

  isQueueProcessing = false;
  console.log(`🏁 Queue processing complete.`);

  if (jobQueue.length > 0) {
    console.log(`🔄 New jobs detected, restarting queue processing...`);
    setTimeout(() => processQueue(), 1000);
  }
}

// ================== DATA SAVER ==================
// Turns Data saver ON for every account at https://x.com/settings/data
// Checked state = checkmark SVG inside the toggle (or aria-checked="true").
const DATA_SAVER_URL = "https://x.com/settings/data";

let isDataSaverRunning = false;
let dataSaverChatId = null;

// Inspect (and optionally click) the Data saver toggle on the settings page.
async function dataSaverProbe(page, doClick) {
  try {
    return await page.evaluate((click) => {
      const CHECK_PATH = "M9.64 18.952l-5.55-4.861";

      // Leaf elements whose text is exactly "Data saver"
      const labels = [...document.querySelectorAll("span, div")].filter(
        (el) =>
          el.childElementCount === 0 &&
          /^data saver$/i.test((el.textContent || "").trim()),
      );
      if (labels.length === 0) return { outcome: "label_not_found" };

      // Climb up from each label until the row's toggle shows up
      let checkbox = null;
      for (const label of labels) {
        let row = label;
        for (let i = 0; i < 10 && row && !checkbox; i++) {
          row = row.parentElement;
          if (!row) break;
          checkbox =
            row.querySelector('[role="checkbox"], [role="switch"]') ||
            [...row.querySelectorAll("div")].find((d) => {
              const cls = typeof d.className === "string" ? d.className : "";
              // X's rounded clickable toggle wrapper
              return cls.includes("r-sdzlij") && cls.includes("r-1ny4l3l");
            }) ||
            null;
        }
        if (checkbox) break;
      }
      if (!checkbox) return { outcome: "checkbox_not_found" };

      // Checked = checkmark SVG inside the toggle, or aria-checked="true"
      const checked =
        !!checkbox.querySelector(`path[d^="${CHECK_PATH}"]`) ||
        checkbox.getAttribute("aria-checked") === "true";

      if (checked) return { outcome: "already_checked" };
      if (!click) return { outcome: "unchecked" };
      checkbox.click();
      return { outcome: "clicked" };
    }, doClick);
  } catch (error) {
    return { outcome: "error", error: error.message };
  }
}

// Enable Data saver for one account: open settings, click the toggle if off.
async function runDataSaverForAccount(
  profileName,
  accountIndex,
  batchSlot = 0,
) {
  const profileDir = getProfileDir(profileName);
  let browser = null;

  try {
    clearChromeSession(profileDir);
    const fingerprint = getAccountFingerprint(accountIndex);

    // Position windows side by side when running 2 accounts at a time
    const WINDOW_WIDTH = 960;
    const WINDOW_HEIGHT = 1080;
    const posX = (batchSlot % 2) * WINDOW_WIDTH; // 0 = left, 960 = right
    const posY = Math.floor(batchSlot / 2) * WINDOW_HEIGHT;

    browser = await puppeteer.launch({
      headless: HEADLESS,
      userDataDir: profileDir,
      protocolTimeout: 120000,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-blink-features=AutomationControlled",
        "--disable-infobars",
        `--window-size=${WINDOW_WIDTH},${WINDOW_HEIGHT}`,
        `--window-position=${posX},${posY}`,
        "--mute-audio",
        "--no-first-run",
        "--no-default-browser-check",
      ],
      defaultViewport: { width: WINDOW_WIDTH, height: WINDOW_HEIGHT },
    });

    // Give Chrome time to fully launch and restore tabs
    await sleep(2000);

    // Reuse a restored X.com tab if there is one, else the first blank tab
    let page = null;
    for (let attempt = 0; attempt < 4 && !page; attempt++) {
      const pages = await browser.pages();
      page =
        pages.find((p) => {
          try {
            const u = p.url();
            return u.includes("x.com") || u.includes("twitter.com");
          } catch (e) {
            return false;
          }
        }) || null;

      if (page) {
        // Close leftover blank/chrome:// tabs
        for (const tab of pages) {
          if (tab === page) continue;
          try {
            const u = tab.url();
            if (u === "about:blank" || u.includes("chrome://")) {
              await tab.close();
            }
          } catch (e) {
            // Ignore errors closing tabs
          }
        }
        break;
      }
      if (attempt < 3) await sleep(1000);
    }
    if (!page) {
      const pages = await browser.pages();
      page = pages[0] || (await browser.newPage());
    }

    try {
      await page.bringToFront();
    } catch (e) {
      // Not critical
    }

    await page.setUserAgent(fingerprint.userAgent);

    await page.evaluateOnNewDocument(() => {
      Object.defineProperty(navigator, "webdriver", {
        get: () => undefined,
      });
      window.chrome = {
        runtime: {},
        loadTimes: function () {},
        csi: function () {},
        app: {},
      };
      const originalQuery = window.navigator.permissions.query;
      window.navigator.permissions.query = (parameters) =>
        parameters.name === "notifications"
          ? Promise.resolve({ state: "granted" })
          : originalQuery(parameters);
      Object.defineProperty(navigator, "plugins", {
        get: () => [1, 2, 3, 4, 5],
      });
      Object.defineProperty(navigator, "languages", {
        get: () => ["en-US", "en"],
      });
    });

    console.log(`🌐 ${profileName}: opening ${DATA_SAVER_URL}...`);
    await page.goto(DATA_SAVER_URL, {
      waitUntil: "networkidle2",
      timeout: 60000,
    });
    await sleepWithJitter(2500, accountIndex);

    // Not-logged-in accounts get redirected to the login flow
    const afterUrl = page.url();
    if (afterUrl.includes("/login") || afterUrl.includes("/i/flow")) {
      console.log(`⚠️ ${profileName} is NOT logged in — skipping.`);
      return { status: "failed", reason: "not logged in" };
    }

    // Probe / click / verify — up to 3 attempts
    let clicked = false;
    let lastOutcome = "unknown";
    for (let attempt = 1; attempt <= 3; attempt++) {
      const state = await dataSaverProbe(page, true);

      if (state.outcome === "already_checked") {
        if (clicked) {
          console.log(`✅ ${profileName}: Data saver enabled.`);
          return { status: "enabled", reason: "data saver turned on" };
        }
        console.log(`⏭️ ${profileName}: Data saver already ON — skipping.`);
        return { status: "skipped", reason: "already enabled" };
      }

      if (
        state.outcome === "label_not_found" ||
        state.outcome === "checkbox_not_found" ||
        state.outcome === "error"
      ) {
        lastOutcome = state.outcome;
        console.log(
          `⏳ ${profileName}: Data saver toggle not ready (attempt ${attempt}/3), waiting...`,
        );
        await sleep(2500);
        continue;
      }

      clicked = true;
      lastOutcome = "clicked";
      console.log(
        `🖱️ ${profileName}: clicked Data saver (attempt ${attempt}).`,
      );
      await sleep(1500); // let X persist the toggle — next probe verifies
    }

    return {
      status: "failed",
      reason: `could not confirm data saver (last: ${lastOutcome})`,
    };
  } catch (error) {
    const reason =
      error?.message?.includes("timed out") || error?.message?.includes("net::")
        ? "navigation/timeout error"
        : error.message;
    console.log(`❌ ${profileName}: data saver failed — ${reason}`);
    return { status: "failed", reason };
  } finally {
    if (browser) {
      try {
        await browser.close();
        console.log(`🔒 Browser closed for ${profileName}`);
      } catch (e) {
        // Ignore close errors
      }
    }
  }
}

// Go through every account (2 at a time) and turn Data saver ON.
async function startDataSaverRun(chatId) {
  if (isDataSaverRunning) {
    await bot.sendMessage(
      chatId,
      "⚠️ Data saver run already in progress — please wait.",
    );
    return;
  }
  if (processingState.isProcessing) {
    await bot.sendMessage(
      chatId,
      "⚠️ A follow job is currently running — wait for it or /cancel first.",
    );
    return;
  }

  isDataSaverRunning = true;
  dataSaverChatId = chatId.toString();
  const startedAt = new Date();
  const results = [];

  try {
    await bot.sendMessage(
      chatId,
      `💾 *Data saver run started*\n\n👥 ${escMd(ACCOUNT_NAMES.length)} accounts · 2 at a time\n\n/cancel to stop`,
      { parse_mode: "MarkdownV2" },
    );

    // Process accounts in parallel batches of 2 (left + right window)
    const CONCURRENCY = 2;

    for (let i = 0; i < ACCOUNT_NAMES.length; i += CONCURRENCY) {
      if (isCancelledFor(chatId)) {
        console.log(`❌ Data saver run cancelled for user ${chatId}`);
        for (const rest of ACCOUNT_NAMES.slice(i)) {
          results.push({ name: rest, status: "skipped", reason: "cancelled" });
        }
        break;
      }

      const batch = ACCOUNT_NAMES.slice(i, i + CONCURRENCY);
      console.log(`\n🔄 Data saver batch: ${batch.join(", ")}`);

      const batchResults = await Promise.all(
        batch.map(async (name, batchIndex) => {
          const accountIndex = i + batchIndex;
          return await runDataSaverForAccount(
            name,
            accountIndex,
            batchIndex, // batchSlot: 0 = left window, 1 = right window
          );
        }),
      );

      results.push(
        ...batchResults.map((r, idx) => ({ name: batch[idx], ...r })),
      );

      if (i + CONCURRENCY < ACCOUNT_NAMES.length) {
        await sleepWithJitter(SLEEP_MS, i); // breathe between batches
      }
    }

    if (isCancelledFor(chatId)) {
      await bot.sendMessage(chatId, "✅ Data saver run cancelled.");
      return;
    }

    const duration = Math.round((Date.now() - startedAt) / 1000);
    const enabled = results.filter((r) => r.status === "enabled").length;
    const alreadyOn = results.filter(
      (r) => r.status === "skipped" && r.reason !== "cancelled",
    ).length;
    const failed = results.filter((r) => r.status === "failed").length;

    let summary =
      `💾 *Data saver run complete*\n\n` +
      `⏱ ${escMd(duration)}s · ✅ Enabled: *${escMd(enabled)}* · ⏭️ Already on: ${escMd(alreadyOn)} · ❌ Failed: ${escMd(failed)}\n` +
      `\n━━━━━━━━━━━━━━━━━━\n`;

    for (const r of results) {
      const icon =
        r.status === "enabled" ? "✅" : r.status === "skipped" ? "⏭️" : "❌";
      summary += `${icon} *${escMd(r.name)}* — ${escMd(r.reason)}\n`;
    }

    await bot.sendMessage(chatId, summary, {
      parse_mode: "MarkdownV2",
      reply_markup: {
        inline_keyboard: [
          [{ text: "💾 Run again", callback_data: "data_saver_run" }],
        ],
      },
    });
  } catch (error) {
    console.error("Error in data saver run:", error.message);
    try {
      await bot.sendMessage(
        chatId,
        `🔥 Data saver run error: ${error.message}`,
      );
    } catch (e) {
      // Ignore
    }
  } finally {
    isDataSaverRunning = false;
    dataSaverChatId = null;
    if (userCancellations[chatId]) {
      delete userCancellations[chatId];
    }
    console.log("🏁 Data saver run finished.");
  }
}

// ================== COMMAND HANDLERS ==================
function isAuthorized(chatId) {
  return AUTHORIZED_CHAT_IDS.includes(chatId.toString());
}

bot.onText(/\/start/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    if (!isAuthorized(chatId)) {
      await bot.sendMessage(
        chatId,
        "⛔ You are not authorized to use this bot.",
      );
      return;
    }

    await bot.sendMessage(
      chatId,
      `✨ *AF Follow Bot*\n\n` +
        `📥 Just send targets — one or many, comma\\-separated, any mix:\n` +
        `\`@elonmusk, elonmusk, https://x\\.com/elonmusk\`\n\n` +
        `♻️ Repeats merge into one — your set stays clean\n` +
        `🚀 Tap *Follow* on the card when ready to run\n\n` +
        `/follow · /datasaver · /status · /cancel · /help`,
      { parse_mode: "MarkdownV2", reply_markup: { remove_keyboard: true } },
    );
  } catch (error) {
    console.error("Error in /start:", error.message);
  }
});

bot.onText(/\/follow/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    if (!isAuthorized(chatId)) {
      await bot.sendMessage(
        chatId,
        "⛔ You are not authorized to use this bot.",
      );
      return;
    }

    if (
      processingState.isProcessing &&
      processingState.currentChatId === chatId.toString()
    ) {
      await bot.sendMessage(
        chatId,
        `⚠️ A job is already running. Use /cancel first or wait for it to finish.`,
      );
      return;
    }

    const session = getSession(chatId) || startSession(chatId);

    // Pre-add any targets typed after the command: /follow @a, b, https://x.com/c
    const inlineText = msg.text.replace(/^\/follow/, "").trim();
    if (inlineText) {
      const { targets, invalid } = parseTargetsFromText(inlineText);
      if (targets.length > 0 || invalid.length > 0) {
        const { added, duplicates } = addTargetsToSession(session, targets);
        await sendCollectionReceipt(chatId, session, {
          added,
          duplicates,
          invalid,
        });
        return;
      }
    }

    await bot.sendMessage(
      chatId,
      `📥 *Send targets*\n\n` +
        `Comma\\-separated, any mix:\n` +
        `\`@a, b, https://x\\.com/c\`` +
        (session.targets.length > 0
          ? `\n\n📦 Set: *${escMd(session.targets.length)}*`
          : ""),
      { parse_mode: "MarkdownV2" },
    );
  } catch (error) {
    console.error("Error in /follow:", error.message);
  }
});

bot.onText(/\/cancel/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    if (!isAuthorized(chatId)) {
      await bot.sendMessage(
        chatId,
        "⛔ You are not authorized to use this bot.",
      );
      return;
    }

    // 1) Cancel active collection session
    if (getSession(chatId)) {
      endSession(chatId);
      await bot.sendMessage(
        chatId,
        "🗑️ Collection cancelled — list discarded.",
      );
      return;
    }

    // 2) Cancel running job
    if (
      processingState.isProcessing &&
      processingState.currentChatId === chatId.toString()
    ) {
      userCancellations[chatId] = { cancelled: true, timestamp: new Date() };
      console.log(`🛑 Cancellation requested by user ${chatId}`);
      await bot.sendMessage(chatId, "🛑 Cancelling your job...");
      return;
    }

    // 3) Remove queued jobs
    if (
      jobQueue.some(
        (job) => job.chatId === chatId.toString() || job.chatId === chatId,
      )
    ) {
      jobQueue = jobQueue.filter(
        (job) => job.chatId !== chatId.toString() && job.chatId !== chatId,
      );
      await bot.sendMessage(chatId, "🗑️ Your queued jobs have been removed.");
      return;
    }

    // 4) Cancel running data saver run
    if (isDataSaverRunning && dataSaverChatId === chatId.toString()) {
      userCancellations[chatId] = { cancelled: true, timestamp: new Date() };
      console.log(`🛑 Data saver cancellation requested by user ${chatId}`);
      await bot.sendMessage(chatId, "🛑 Cancelling data saver run...");
      return;
    }

    await bot.sendMessage(chatId, "ℹ️ Nothing to cancel.");
  } catch (error) {
    console.error("Error in /cancel:", error.message);
  }
});

bot.onText(/\/status/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    if (!isAuthorized(chatId)) {
      await bot.sendMessage(
        chatId,
        "⛔ You are not authorized to use this bot.",
      );
      return;
    }

    let statusText = `📊 *BOT STATUS*\n\n`;

    // Collection session state
    const session = getSession(chatId);
    if (session) {
      statusText += `📥 Collecting: *${escMd(session.targets.length)}* target\\(s\\)\n`;
      if (session.targets.length > 0) {
        statusText += `   └─ ${sessionTargetList(session, 15)}\n`;
      }
      statusText += `   \\(${session.awaitingConfirm ? "awaiting confirmation" : "still collecting — type done when finished"}\\)\n\n`;
    }

    if (processingState.isProcessing) {
      const elapsed = Math.round(
        (Date.now() - processingState.startTime) / 1000,
      );
      statusText += `🔄 Currently processing:\n`;
      statusText += `   ├─ Targets: ${escMd(processingState.currentJob?.urls?.length || 0)}\n`;
      statusText += `   ├─ Requested by: chat ${escMd(processingState.currentChatId)}\n`;
      statusText += `   └─ Elapsed: ${escMd(elapsed)}s\n`;
    } else {
      statusText += `💤 No job running\n`;
    }

    statusText += `\n📝 Queue: ${escMd(jobQueue.length)} job\\(s\\) waiting`;

    await bot.sendMessage(chatId, statusText, { parse_mode: "MarkdownV2" });
  } catch (error) {
    console.error("Error in /status:", error.message);
  }
});

bot.onText(/\/help/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    if (!isAuthorized(chatId)) {
      await bot.sendMessage(
        chatId,
        "⛔ You are not authorized to use this bot.",
      );
      return;
    }

    await bot.sendMessage(
      chatId,
      `❓ *AF Follow Bot*\n\n` +
        `1️⃣ Paste targets — \`@a, b, https://x\\.com/c\` \\(comma\\-separated, any mix\\)\n` +
        `2️⃣ Tap *Follow* on the card when ready\n` +
        `3️⃣ Every account follows each target — full summary at the end\n\n` +
        `♻️ Duplicates merge into one automatically\n` +
        `⏭️ Own profiles & already\\-following users are skipped\n` +
        `💾 /datasaver — turn Data saver ON for every account\n\n` +
        `/follow · /datasaver · /status · /cancel`,
      { parse_mode: "MarkdownV2" },
    );
  } catch (error) {
    console.error("Error in /help:", error.message);
  }
});

bot.onText(/\/datasaver/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    if (!isAuthorized(chatId)) {
      await bot.sendMessage(
        chatId,
        "⛔ You are not authorized to use this bot.",
      );
      return;
    }

    // Fire-and-forget — startDataSaverRun guards itself and sends progress.
    startDataSaverRun(chatId).catch((e) =>
      console.error("Error in /datasaver:", e.message),
    );
  } catch (error) {
    console.error("Error in /datasaver:", error.message);
  }
});

// ================== MESSAGE HANDLER (Interactive Collection Flow) ==================
bot.on("message", async (msg) => {
  try {
    const chatId = msg.chat.id;
    const text = (msg.text || "").trim();

    if (!isAuthorized(chatId)) return;

    // Ignore commands (handled above)
    if (text.startsWith("/")) return;

    const lower = text.toLowerCase();
    let session = getSession(chatId);

    // Finish collecting → show confirmation
    if (FINISH_WORDS.has(lower)) {
      if (!session || session.targets.length === 0) {
        await bot.sendMessage(
          chatId,
          `🤷 Set is empty — send some targets first.`,
        );
        return;
      }
      await askForConfirmation(chatId, session);
      return;
    }

    // Parse targets from this message (comma/space/newline separated, any mix)
    const { targets, invalid } = parseTargetsFromText(text);

    // No session yet — start one automatically as soon as targets arrive
    if (!session) {
      if (targets.length === 0) {
        await bot.sendMessage(
          chatId,
          `👋 Send targets like \`@a, b, https://x\\.com/c\``,
          { parse_mode: "MarkdownV2" },
        );
        return;
      }
      session = startSession(chatId);
    }

    session.awaitingConfirm = false;

    if (targets.length > 0) {
      const { added, duplicates } = addTargetsToSession(session, targets);
      await sendCollectionReceipt(chatId, session, {
        added,
        duplicates,
        invalid,
      });
    } else {
      await bot.sendMessage(
        chatId,
        `🤔 Not a username/link — try \`@name\` or \`https://x\\.com/name\``,
        { parse_mode: "MarkdownV2" },
      );
    }
  } catch (error) {
    console.error("Error in message handler:", error.message);
  }
});

// ================== CALLBACK QUERY HANDLER (Confirm / Add more / Cancel) ==================
bot.on("callback_query", async (query) => {
  try {
    const chatId = query.message?.chat?.id;
    if (!chatId || !isAuthorized(chatId)) return;

    const session = getSession(chatId);

    if (query.data === "confirm_start") {
      if (!session || session.targets.length === 0) {
        await bot.sendMessage(
          chatId,
          `⚠️ No targets to process. Send /follow to start again.`,
        );
        endSession(chatId);
      } else {
        const urls = session.targets.map((t) => t.url);
        endSession(chatId);
        await processJob(urls, chatId);
      }
    } else if (query.data === "add_more") {
      if (session) {
        session.awaitingConfirm = false;
        await bot.sendMessage(
          chatId,
          `📥 Send more targets\n\n📦 Set: *${escMd(session.targets.length)}*`,
          { parse_mode: "MarkdownV2" },
        );
      } else {
        await bot.sendMessage(
          chatId,
          `⚠️ Session expired. Send /follow to start again.`,
        );
      }
    } else if (query.data === "cancel_collect") {
      endSession(chatId);
      await bot.sendMessage(chatId, "🗑 Set cleared.");
    } else if (query.data === "start_new") {
      startSession(chatId);
      await bot.sendMessage(
        chatId,
        `✨ Send targets — comma\\-separated, any mix\\. Type \`done\` when finished\\.`,
        { parse_mode: "MarkdownV2" },
      );
    } else if (query.data === "data_saver_run") {
      startDataSaverRun(chatId).catch((e) =>
        console.error("Error starting data saver run:", e.message),
      );
    }

    await bot.answerCallbackQuery(query.id).catch(() => {});
  } catch (error) {
    console.error("Error in callback handler:", error.message);
    try {
      await bot.answerCallbackQuery(query.id);
    } catch (e) {
      // Ignore
    }
  }
});

// ================== ERROR HANDLING ==================
bot.on("polling_error", (error) => {
  console.error("⚠️ Polling error:", error.code, error.message);
});

// ================== STARTUP ==================
console.log("🚀 AF Follow Bot starting...");
console.log(`👥 Accounts configured: ${ACCOUNT_NAMES.length}`);
console.log(`📱 Bot is running. Send profile links to start a follow job.`);

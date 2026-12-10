import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import fs from "fs";
import path from "path";
import readline from "readline";
import axios from "axios";

// 🧩 Enable stealth plugin to bypass bot detection
puppeteer.use(StealthPlugin());

// ================== COMMAND LINE ARGUMENTS ==================
// Parse command line arguments: node discsix.js --profile "https://x.com/someuser" --repeat 3
function parseArgs() {
  const args = process.argv.slice(2);
  const config = {
    profile: null,
    repeat: null,
    stopUrl: null,
    maxTweets: null,
    autoFix: undefined, // undefined = not passed → default ON
    mainAccount: null,
    actions: {
      like: false,
      bookmark: false,
      retweet: false,
      comment: false,
    },
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--profile" && args[i + 1]) {
      config.profile = args[i + 1];
      i++;
    } else if (args[i] === "--repeat" && args[i + 1]) {
      config.repeat = parseInt(args[i + 1]);
      i++;
    } else if (args[i] === "--stop-url" && args[i + 1]) {
      config.stopUrl = args[i + 1];
      i++;
    } else if (args[i] === "--max-tweets" && args[i + 1]) {
      config.maxTweets = parseInt(args[i + 1]);
      i++;
    } else if (args[i] === "--auto-fix" && args[i + 1]) {
      config.autoFix = args[i + 1] === "true";
      i++;
    } else if (args[i] === "--main-account" && args[i + 1]) {
      config.mainAccount = args[i + 1];
      i++;
    } else if (args[i] === "--accounts" && args[i + 1]) {
      config.accounts = args[i + 1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      i++;
    } else if (args[i] === "--concurrency" && args[i + 1]) {
      const n = parseInt(args[i + 1]);
      if (!isNaN(n) && n >= 1) config.concurrency = n;
      i++;
    } else if (args[i] === "--like") {
      config.actions.like = true;
    } else if (args[i] === "--bookmark") {
      config.actions.bookmark = true;
    } else if (args[i] === "--retweet") {
      config.actions.retweet = true;
    } else if (args[i] === "--comment") {
      config.actions.comment = true;
    }
  }

  return config;
}

const cliArgs = parseArgs();

// ================== CONFIG ==================
// Use CLI args if provided, otherwise use defaults (matching controller defaults)
const PROFILE_URL = cliArgs.profile || "https://x.com/escorpioooo_";
const STOP_AT_TWEET_URL =
  cliArgs.stopUrl ||
  "https://x.com/escorpioooo_/status/2100957657238544648?s=46";
const MAX_TWEETS = cliArgs.maxTweets || null;

// AUTO LEFTOUT FIX: keep running alts → fix left out posts with the main
// account → rerun, until NOTHING is left out. When OFF → OLD behavior: run
// alts once, report left outs, stop (no fix pass).
const AUTO_FIX = cliArgs.autoFix === undefined ? true : cliArgs.autoFix;

// Main account that owns the end/stop url tweet. It must already be logged in on
// its Chrome profile (dir: Account_<name>). It re-posts the end url + the left out
// posts so they jump above the stop marker, then the alts rerun from the beginning.
// Set from the controller (Settings → Main Account) or this fallback constant.
const MAIN_ACCOUNT_NAME = cliArgs.mainAccount || "meera";
const MAX_FIX_ROUNDS = 10; // Safety cap for fix-leftout cycles per iteration

const BASE_USER_DATA_DIR =
  process.env.BASE_USER_DATA_DIR ||
  "C:\\Users\\venka\\AppData\\Local\\Google\\Chrome\\User Data\\Automation";

// Multiple accounts configuration
// const ACCOUNT_NAMES = [
//   "adore",
//   "orange",
//   "bluemoon",
//   "kiran",
//   "hibye",
//   "inyvix",
//   // "bae",
//   "nyra",
//   "arra",
//   // "ivy",
//   // "ixyi",
//   // "water1",
//   // "water2",
//   // "water3",
//   // "fire1",
//   // "fire2",
//   // "fire3",
//   // "ivy",
// ];
let ACCOUNT_NAMES = [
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
  "adore",
  "bluemoon",
  "karna",
  "hibye",
  "inyvix",
  "heat1",
  "heat2",
  "heat3",
];

// The controller can pass the selected accounts (--accounts a,b,c) — override
if (cliArgs.accounts && cliArgs.accounts.length > 0) {
  ACCOUNT_NAMES = cliArgs.accounts;
  console.log(
    `👥 Using ${ACCOUNT_NAMES.length} account(s) selected in the controller`,
  );
}
const REGISTER_MODE = false; // Set to true to register accounts, false to perform actions
const HEADLESS = false;
const REPEAT_COUNT = cliArgs.repeat || 2; // Number of times to repeat (0 = run once, >0 = repeat that many times)

// ================== ACTION CONFIG ==================
// Use CLI args if provided, otherwise use default (like only, matching controller default)
// If no CLI action flags are provided, default to like only
const hasActionFlags = Object.values(cliArgs.actions).some((v) => v === true);
const DO_LIKE = hasActionFlags ? cliArgs.actions.like : true;
const DO_BOOKMARK = hasActionFlags ? cliArgs.actions.bookmark : false;
const DO_RETWEET = hasActionFlags ? cliArgs.actions.retweet : false;
const DO_COMMENT = hasActionFlags ? cliArgs.actions.comment : false;

// ================== DISCORD REPORT CONFIG ==================
// The final report (usernames, left-out list) is posted directly into the
// Discord channel via the bot's REST API — same pattern as the old Telegram
// sendMessage. discsix-controller.js sets both env vars when spawning.
const DISCORD_BOT_TOKEN = process.env.DISCORD_BOT_TOKEN || "";
const DISCORD_CHANNEL_ID = process.env.DISCORD_CHANNEL_ID || "";
const SEND_TO_DISCORD = true; // Set to false to disable Discord notifications

const SLEEP_MS = 800; // Base delay between actions (milliseconds)
const ACCOUNT_STAGGER = 4000; // Stagger delay between accounts (ms)
const SCROLL_PAUSE_MS = 2000; // Pause between scrolls to find new tweets (increased for reliability across accounts)
const TWEETS_BEFORE_VERIFY = null; // Disabled - no verification, just keep scrolling
const SCROLL_PERCENTAGE = 0.4; // Scroll by 40% of viewport height to be safer and not miss tweets
const STOP_AT_TWEET_ID = null; // Extract tweet ID from URL, or set to null for no limit
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// ================== ANTI-DETECTION CONFIG ==================
// Pool of realistic user agents (different browsers, OS versions)
const USER_AGENTS = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0",
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  "Mozilla/5.0 (Windows NT 11.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
];

// Pool of realistic viewport sizes
const VIEWPORT_SIZES = [
  { width: 1920, height: 1080 },
  { width: 1366, height: 768 },
  { width: 1440, height: 900 },
  { width: 1536, height: 864 },
  { width: 1280, height: 720 },
  { width: 1600, height: 900 },
  { width: 2560, height: 1440 },
  { width: 1680, height: 1050 },
];

// Seeded random for consistent fingerprints per account
function getAccountFingerprint(accountIndex) {
  const seed = accountIndex * 9301 + 49297; // Simple hash seed
  const uaIndex = seed % USER_AGENTS.length;
  const vpIndex = (seed * 7) % VIEWPORT_SIZES.length;
  return {
    userAgent: USER_AGENTS[uaIndex],
    viewport: VIEWPORT_SIZES[vpIndex],
  };
}

// Sleep with random jitter (±20%)
function sleepWithJitter(ms, accountIndex) {
  const seed = accountIndex * 7919;
  const jitter = ((seed % 40) - 20) / 100; // -20% to +20%
  const actualMs = Math.floor(ms * (1 + jitter));
  return sleep(actualMs);
}

// Add account-specific offset to avoid synchronized actions
function getAccountOffset(accountIndex) {
  // Each account gets a unique timing offset (0-2000ms)
  return (accountIndex * 977) % 2000;
}

// ✅ Random quotes
const QUOTES = [
  "This hit different.",
  "Real love will feel so peaceful after this.",
  "The right person will make all this make sense.",
  "Healing era activated.",
  "Sometimes the wrong person teaches the best lessons.",
  "Your future self is smiling at you right now.",
  "The right love won't drain you.",
  "This is growth in one sentence.",
  "Imagine loving the right person with a healed heart.",
  "Your love was never the problem.",
  "One day this will all feel worth it.",
  "You deserve someone who matches that energy.",
  "Your capacity to love is your superpower.",
  "The right person will feel like home.",
  "This is the most beautiful kind of realization.",
];

// CLI helper
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const askYesNo = (q) =>
  new Promise((resolve) => {
    rl.question(`${q}\n1) Yes\n2) No\n> `, (ans) => {
      ans = ans.trim().toLowerCase();
      resolve(ans === "1" || ans.startsWith("y"));
    });
  });

// ================== DISCORD SEND FUNCTION ==================
async function sendToDiscord(message) {
  if (
    !SEND_TO_DISCORD ||
    !DISCORD_BOT_TOKEN ||
    !DISCORD_CHANNEL_ID
  ) {
    return;
  }

  try {
    // Discord caps a single message at 2000 characters — split long
    // reports (big username lists) into chunks on line boundaries.
    const chunks = [];
    let remaining = message;
    while (remaining.length > 2000) {
      let cut = remaining.lastIndexOf("\n", 2000);
      if (cut <= 0) cut = 2000;
      chunks.push(remaining.slice(0, cut));
      remaining = remaining.slice(cut);
    }
    if (remaining.length > 0) chunks.push(remaining);

    const url = `https://discord.com/api/v10/channels/${DISCORD_CHANNEL_ID}/messages`;

    for (const chunk of chunks) {
      await axios.post(
        url,
        { content: chunk },
        { headers: { Authorization: `Bot ${DISCORD_BOT_TOKEN}` } },
      );
    }
    console.log("✅ Report sent to Discord as the bot!");
  } catch (error) {
    console.error(
      "⚠️ Failed to send to Discord:",
      error.response?.data || error.message,
    );
  }
}

// ================== PROGRESS STATUS (for controller) ==================
// Emits one machine-readable line per state change; the controller parses it
// and shows it on the 📊 Status button.
const RUN_STATUS = {};
function updateStatus(patch) {
  try {
    Object.assign(RUN_STATUS, patch);
    console.log(`PROGRESS_JSON:${JSON.stringify(RUN_STATUS)}`);
  } catch {}
}

// Ensure base folder
if (!fs.existsSync(BASE_USER_DATA_DIR))
  fs.mkdirSync(BASE_USER_DATA_DIR, { recursive: true });

// Get profile directory
function getProfileDir(name) {
  const dir = path.join(BASE_USER_DATA_DIR, `Account_${name}`);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// Clear Chrome session files to prevent tab restore
function clearChromeSession(profileDir) {
  try {
    const sessionFiles = [
      path.join(profileDir, "Default", "Session"),
      path.join(profileDir, "Default", "Session Storage"),
      path.join(profileDir, "Default", "Current Session"),
      path.join(profileDir, "Default", "Current Tabs"),
      path.join(profileDir, "Default", "Last Session"),
      path.join(profileDir, "Default", "Last Tabs"),
      // path.join(profileDir, "Default", "Preferences"),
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
          // Ignore errors, file might be locked
        }
      }
    });

    // Also clear for Profile 1, Profile 2, etc.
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

// Check login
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

// ================== ACTION LOGIC ==================
async function processProfile(
  profileDir,
  profileName,
  accountIndex,
  batchSlot = 0,
) {
  // Clear Chrome session files BEFORE launching to prevent tab restore
  clearChromeSession(profileDir);

  // Get consistent fingerprint for this account
  const fingerprint = getAccountFingerprint(accountIndex);

  // Collection to store usernames whose tweets were processed
  const processedTweetUsernames = new Set();

  // Collection of canonical status links processed (for left-out fixing)
  const processedLinks = new Set();

  // Calculate window position for 2 windows side by side (50% width, full height)
  // Slot 0: left, Slot 1: right
  const WINDOW_WIDTH = 960; // 50% of 1920 screen width
  const WINDOW_HEIGHT = 1080; // Full screen height
  const posX = batchSlot * WINDOW_WIDTH; // 0 for left, 960 for right
  const posY = 0; // Full height from top

  console.log(`\n🚀 Launching Chrome for: ${profileName}`);
  console.log(`   ├─ UA: ${fingerprint.userAgent.substring(0, 50)}...`);
  console.log(
    `   └─ Window: ${WINDOW_WIDTH}x${WINDOW_HEIGHT} at [${posX}, ${posY}] (${batchSlot === 0 ? "Left" : "Right"})`,
  );

  const browser = await puppeteer.launch({
    headless: HEADLESS,
    userDataDir: profileDir,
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
    // CRITICAL FIX: Give Chrome time to fully launch and restore tabs
    console.log(`⏳ Waiting for Chrome to fully launch...`);
    await sleep(2000); // Wait 2 seconds for Chrome to stabilize

    // CRITICAL FIX: Check for X.com tabs with retry mechanism (max 4 retries)
    console.log(`🔍 Checking for restored X.com tabs...`);

    let xTab = null;
    let pages = [];
    let retries = 0;
    const maxRetries = 4; // 4 retries is enough

    // Retry loop to find X.com tab with delays between attempts
    while (retries < maxRetries && !xTab) {
      try {
        pages = await browser.pages();

        // Identify X.com tabs vs blank tabs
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
          // Close all blank tabs
          for (const tab of blankTabs) {
            try {
              await tab.close();
            } catch (e) {
              // Ignore errors closing tabs
            }
          }
          break;
        }

        // X tab not found, wait and retry
        retries++;
        if (retries < maxRetries) {
          console.log(
            `⏳ No X.com tab found yet, retrying in 1s... (${retries}/${maxRetries})`,
          );
          await sleep(1000); // Wait 1 second before retry
        }
      } catch (error) {
        console.log(`⚠️ Error checking pages: ${error.message}, retrying...`);
        retries++;
        if (retries < maxRetries) {
          await sleep(1000);
        }
      }
    }

    // Use X tab if found, otherwise get a blank tab and navigate to X.com
    let page;
    if (xTab) {
      console.log(`✅ Using restored X.com tab`);
      page = xTab;
    } else {
      console.log(`⚠️ No X.com tab found after ${maxRetries} retries`);
      console.log(`📝 Will navigate blank tab to X.com...`);

      // Get existing pages or create new one
      pages = await browser.pages();
      page = pages[0] || (await browser.newPage());

      // Navigate to X.com and wait for it to load
      console.log(`🌐 Navigating to X.com...`);
      await page.goto("https://x.com/home", {
        waitUntil: "networkidle2",
        timeout: 60000,
      });
      console.log(`✅ Successfully navigated to X.com`);
    }

    // CRITICAL: Bring the correct tab to focus and verify it's active
    try {
      await page.bringToFront();
      await sleep(300); // Increased delay to ensure tab is active
    } catch (e) {
      console.log(`⚠️ Could not bring tab to front: ${e.message}`);
      // If bringToFront fails, try to create a new page
      try {
        page = await browser.newPage();
        console.log(`✅ Created new page instead`);
        // Navigate new page to X.com
        console.log(`🌐 Navigating new page to X.com...`);
        await page.goto("https://x.com/home", {
          waitUntil: "networkidle2",
          timeout: 60000,
        });
      } catch (newPageError) {
        console.log(`⚠️ Could not create new page: ${newPageError.message}`);
        throw new Error("Cannot get a valid page to work with");
      }
    }

    // CRITICAL: Verify page is still valid before proceeding
    try {
      const currentUrl = page.url();
      console.log(`🔍 Current tab URL: ${currentUrl}`);

      if (currentUrl.includes("x.com") || currentUrl.includes("twitter.com")) {
        console.log(`✅ On X.com tab, ready to proceed!`);
      } else {
        console.log(
          `⚠️ Not on X.com tab (URL: ${currentUrl}), will navigate...`,
        );
        console.log(`🌐 Navigating to X.com...`);
        await page.goto("https://x.com/home", {
          waitUntil: "networkidle2",
          timeout: 60000,
        });
        console.log(`✅ Successfully navigated to X.com`);
      }
    } catch (urlError) {
      console.log(`⚠️ Could not get page URL: ${urlError.message}`);
      throw new Error("Page is not usable, cannot proceed");
    }

    await page.setUserAgent(fingerprint.userAgent);

    // Enhanced anti-detection script
    await page.evaluateOnNewDocument(() => {
      // Hide webdriver
      Object.defineProperty(navigator, "webdriver", {
        get: () => undefined,
      });
      // Mock Chrome object
      window.chrome = {
        runtime: {},
        loadTimes: function () {},
        csi: function () {},
        app: {},
      };
      // Mock permissions
      const originalQuery = window.navigator.permissions.query;
      window.navigator.permissions.query = (parameters) =>
        parameters.name === "notifications"
          ? Promise.resolve({ state: "granted" })
          : originalQuery(parameters);
      // Mock plugins
      Object.defineProperty(navigator, "plugins", {
        get: () => [1, 2, 3, 4, 5],
      });
      // Mock languages
      Object.defineProperty(navigator, "languages", {
        get: () => ["en-US", "en"],
      });
    });

    await page.goto("https://x.com/home", {
      waitUntil: "networkidle2",
      timeout: 80000,
    });
    await sleepWithJitter(SLEEP_MS, accountIndex);

    if (!(await isLoggedIn(page))) {
      console.log(`⚠️ ${profileName} is NOT logged in.`);
      return { name: profileName, success: false, reason: "Not logged in" };
    }

    console.log(`✅ ${profileName} is logged in — proceeding...`);

    // Give time to change settings before going to profile
    console.log(
      `⏳ You have 10 seconds to change settings before navigating to profile...`,
    );
    await sleep(10000); // 10 seconds to change settings before profile navigation

    // Navigate to profile reposts
    console.log(`📍 Navigating to profile reposts: ${PROFILE_URL}/reposts`);
    try {
      await page.goto(`${PROFILE_URL}/reposts`, {
        waitUntil: "networkidle2",
        timeout: 60000,
      });
    } catch (err) {
      console.log(`⚠️ Navigation timeout, but continuing...`);
    }

    // Wait a bit for page to fully load
    await sleep(2000);

    // Verify page loaded successfully
    const tweetsOnScreen = await page.$$('[data-testid="tweet"]');
    console.log(`📱 Found ${tweetsOnScreen.length} tweets on initial load`);

    if (tweetsOnScreen.length === 0) {
      console.log(
        `⚠️ No tweets found on initial load. Waiting and retrying...`,
      );
      await sleep(3000);
      const retryTweets = await page.$$('[data-testid="tweet"]');
      console.log(`📱 Retry found ${retryTweets.length} tweets`);
    }

    // Scroll to top to ensure we start fresh
    await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
    await sleep(1000);

    console.log(`\n🎯 Starting NORMAL MODE - Processing from top to bottom...`);
    console.log(
      `⚙️ Actions enabled: ${DO_LIKE ? "✅ Like" : "❌ Like"}, ${DO_RETWEET ? "✅ Retweet" : "❌ Retweet"}, ${DO_BOOKMARK ? "✅ Bookmark" : "❌ Bookmark"}, ${DO_COMMENT ? "✅ Comment" : "❌ Comment"}`,
    );

    // Extract stop tweet ID if URL provided
    let stopAtTweetId = STOP_AT_TWEET_ID;
    if (STOP_AT_TWEET_URL && !stopAtTweetId) {
      const match = STOP_AT_TWEET_URL.match(/status\/(\d+)/);
      if (match) {
        stopAtTweetId = match[1];
        console.log(`🛑 Will stop when reaching tweet: ${stopAtTweetId}`);
      }
    }

    if (MAX_TWEETS) {
      console.log(`📊 Will process max ${MAX_TWEETS} tweets`);
    } else {
      console.log(`♾️ Unlimited mode - will continue until manually stopped`);
    }

    if (stopAtTweetId) {
      console.log(`📍 Stop marker set: Will stop at tweet ${stopAtTweetId}`);
    }

    let processedTweets = 0;
    let processedTweetIds = new Set(); // Track processed tweets to avoid duplicates
    let allSeenTweetIds = new Set(); // Track ALL tweets we've ever seen (including skipped)
    let lastHeight = 0;
    let scrollAttempts = 0;
    const MAX_SCROLL_ATTEMPTS = 50; // Increased patience - don't give up easily on large timelines

    while (true) {
      // Check if we've reached max tweets (if set)
      if (MAX_TWEETS && processedTweets >= MAX_TWEETS) {
        console.log(`\n🎉 Reached maximum tweet limit: ${MAX_TWEETS}`);
        break;
      }

      // Find all tweet elements on current page
      const tweets = await page.$$('[data-testid="tweet"]');
      const currentTweetCount = tweets.length;
      console.log(`📜 Found ${currentTweetCount} tweets on current screen`);

      // Process tweets from top to bottom (newest to oldest) - natural reading order
      for (let i = 0; i < currentTweetCount; i++) {
        if (MAX_TWEETS && processedTweets >= MAX_TWEETS) break;

        try {
          const tweet = tweets[i];

          // Get tweet ID to check if already processed
          const tweetId = await page.evaluate((el) => {
            const link = el.querySelector('a[href*="/status/"]');
            return link ? link.getAttribute("href") : null;
          }, tweet);

          if (!tweetId) {
            continue; // Skip if no ID
          }

          // Track all tweets we've seen
          allSeenTweetIds.add(tweetId);

          if (processedTweetIds.has(tweetId)) {
            continue; // Skip if already processed
          }

          processedTweetIds.add(tweetId);

          // Canonical status link (used to fix left-out posts later)
          const linkMatch = tweetId.match(/\/([^\/]+)\/status\/(\d+)/);
          if (linkMatch) {
            processedLinks.add(
              `https://x.com/${linkMatch[1]}/status/${linkMatch[2]}`,
            );
          }

          // Check if we've reached the stop tweet
          if (stopAtTweetId && tweetId.includes(stopAtTweetId)) {
            console.log(`\n🛑 Reached stop marker tweet: ${tweetId}`);
            console.log(`✅ Processing complete! Stopped at designated tweet.`);
            console.log(`📊 Total tweets processed: ${processedTweets}`);
            return {
              name: profileName,
              success: true,
              tweetsProcessed: processedTweets,
              processedUsernames: Array.from(processedTweetUsernames),
              processedLinks: Array.from(processedLinks),
              stoppedAt: stopAtTweetId,
            };
          }

          // Only show detailed log every 20 tweets
          if (processedTweets % 20 === 0) {
            console.log(
              `\n🎯 Processing tweet ${processedTweets + 1}: ${tweetId}`,
            );
          }

          // Scroll tweet into view (but don't click/open it)
          await page.evaluate((el) => {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
          }, tweet);
          await sleepWithJitter(400, accountIndex);

          // Extract username from tweet (author of the tweet)
          try {
            const tweetAuthor = await page.evaluate((el) => {
              // Method 1: Extract from tweet link URL (MOST RELIABLE)
              const linkElement = el.querySelector('a[href*="/status/"]');
              if (linkElement) {
                const href = linkElement.getAttribute("href");
                const match = href.match(/com\/([^\/]+)\/status\//);
                if (match && match[1]) {
                  return "@" + match[1];
                }
              }

              // Method 2: Look for all text content and find @ pattern
              const allText = el.textContent;
              const matches = allText.match(/@([a-zA-Z0-9_]{1,15})/g);
              if (matches && matches.length > 0) {
                // Return the first match (usually the tweet author)
                return matches[0];
              }

              return null;
            }, tweet);

            if (tweetAuthor && !processedTweetUsernames.has(tweetAuthor)) {
              processedTweetUsernames.add(tweetAuthor);
            }
          } catch (e) {
            // Silently skip errors
          }

          // ❤️ Like (direct from timeline, don't open tweet)
          if (DO_LIKE) {
            try {
              const likeButton = await tweet.$('[data-testid="like"]');
              if (likeButton) {
                // Scroll element into view and wait for stability
                await page.evaluate((el) => {
                  el.scrollIntoView({ behavior: "smooth", block: "center" });
                }, likeButton);
                await sleepWithJitter(300, accountIndex);

                // Check if already liked (added more checks)
                const isLiked = await page.evaluate((el) => {
                  const ariaLabel = el.getAttribute("aria-label");
                  return (
                    ariaLabel?.includes("Unlike") ||
                    ariaLabel?.includes("Liked") ||
                    el.querySelector('svg[g="red"]') !== null ||
                    el.querySelector('[data-testid="unlike"]') !== null
                  );
                }, likeButton);

                if (!isLiked) {
                  // Use evaluate for more reliable click
                  await page.evaluate((el) => {
                    el.click();
                  }, likeButton);
                  await sleepWithJitter(800, accountIndex);
                  console.log(`❤️ Liked tweet`);
                } else {
                  console.log(`⏭️ Already liked - skipping`);
                }
              }
            } catch (e) {
              console.log(`⚠️ Like error: ${e.message}`);
            }
          }

          // 🔁 Retweet (direct from timeline, don't open tweet)
          if (DO_RETWEET) {
            try {
              const retweetButton = await tweet.$('[data-testid="retweet"]');
              if (retweetButton) {
                const isRetweeted = await page.evaluate((el) => {
                  const ariaLabel = el.getAttribute("aria-label");
                  return (
                    ariaLabel?.includes("Undo retweet") ||
                    ariaLabel?.includes("Retweeted")
                  );
                }, retweetButton);

                if (!isRetweeted) {
                  await retweetButton.click();
                  await sleepWithJitter(300, accountIndex);

                  const menuItems = await page.$$('[role="menuitem"]');
                  if (menuItems.length > 0) {
                    await menuItems[0].click();
                    await sleepWithJitter(700, accountIndex);
                    console.log(`🔁 Retweeted tweet`);
                  }
                } else {
                  console.log(`⏭️ Already retweeted - skipping`);
                }
              }
            } catch (e) {
              console.log(`⚠️ Retweet error: ${e.message}`);
            }
          }

          // 🔖 Bookmark (direct from timeline, don't open tweet)
          if (DO_BOOKMARK) {
            try {
              const bookmarkButton = await tweet.$('[data-testid="bookmark"]');
              if (bookmarkButton) {
                const isBookmarked = await page.evaluate((el) => {
                  const ariaLabel = el.getAttribute("aria-label");
                  return (
                    ariaLabel?.includes("Remove") ||
                    ariaLabel?.includes("Bookmarked")
                  );
                }, bookmarkButton);

                if (!isBookmarked) {
                  await bookmarkButton.click();
                  await sleepWithJitter(500, accountIndex);
                  console.log(`🔖 Bookmarked tweet`);
                } else {
                  console.log(`⏭️ Already bookmarked - skipping`);
                }
              }
            } catch (e) {
              console.log(`⚠️ Bookmark error: ${e.message}`);
            }
          }

          processedTweets++;

          // Show progress summary every 20 tweets
          if (processedTweets % 20 === 0) {
            console.log(
              `📊 Progress: ${processedTweets}${MAX_TWEETS ? "/" + MAX_TWEETS : ""} tweets processed | 💪 Still working...`,
            );
          }

          // Small delay between tweets to appear more natural
          await sleepWithJitter(SLEEP_MS, accountIndex);
        } catch (e) {
          console.log(`⚠️ Error processing tweet: ${e.message}`);
        }
      }

      // Smooth scroll down using percentage of viewport to avoid missing edge tweets
      console.log(
        `\n⬇️ Scrolling down (60% of viewport) to load more tweets...`,
      );

      const viewportHeight = await page.evaluate(() => window.innerHeight);
      const scrollDistance = Math.floor(viewportHeight * SCROLL_PERCENTAGE);

      // Do multiple small scrolls to ensure Twitter's lazy loading triggers properly
      const scrollSteps = 3;
      const stepDistance = Math.floor(scrollDistance / scrollSteps);
      for (let step = 0; step < scrollSteps; step++) {
        await page.evaluate((distance) => {
          window.scrollBy({ top: distance, behavior: "smooth" });
        }, stepDistance);
        await sleep(500); // Wait between scroll steps
      }

      // Wait for content to load - Twitter needs time to fetch tweets
      console.log(`⏳ Waiting for content to load...`);
      const accountOffset = getAccountOffset(accountIndex);
      await sleepWithJitter(SCROLL_PAUSE_MS + accountOffset, accountIndex);

      // Check current scroll position vs total page height
      const scrollInfo = await page.evaluate(() => {
        return {
          scrollTop: window.scrollY,
          scrollHeight: document.body.scrollHeight,
          clientHeight: window.innerHeight,
        };
      });

      const newHeight = scrollInfo.scrollHeight;
      const currentScroll = scrollInfo.scrollTop;
      const maxScroll = newHeight - scrollInfo.clientHeight;

      console.log(
        `📏 Scroll: ${currentScroll}px / ${maxScroll}px (Total: ${newHeight}px)`,
      );

      // Check if we've reached the end or no new content
      if (newHeight === lastHeight) {
        scrollAttempts++;
        console.log(
          `🔄 No new content loaded (attempt ${scrollAttempts}/${MAX_SCROLL_ATTEMPTS})`,
        );

        if (scrollAttempts >= MAX_SCROLL_ATTEMPTS) {
          console.log(
            `\n🏁 Max scroll attempts reached. This might be the end or a glitch.`,
          );
          console.log(
            `📍 Current position: ${currentScroll}px, Total page: ${newHeight}px`,
          );
          console.log(
            `🎯 If target tweet not found, try running again - Twitter might have glitched.`,
          );

          // One final check - try to scroll to absolute bottom
          console.log(`🔍 Final check - scrolling to absolute bottom...`);
          await page.evaluate(() => {
            window.scrollTo({
              top: document.body.scrollHeight,
              behavior: "smooth",
            });
          });
          await sleep(3000);

          const finalTweets = await page.$$('[data-testid="tweet"]');
          const finalTweetIds = new Set();
          for (const tweet of finalTweets) {
            try {
              const tweetId = await page.evaluate((el) => {
                const link = el.querySelector('a[href*="/status/"]');
                return link ? link.getAttribute("href") : null;
              }, tweet);
              if (tweetId) finalTweetIds.add(tweetId);
            } catch {}
          }

          console.log(
            `📊 Final check found ${finalTweetIds.size} unique tweets`,
          );

          // Check if our target is in the final set
          if (stopAtTweetId) {
            let foundTarget = false;
            for (const tweetId of finalTweetIds) {
              if (tweetId.includes(stopAtTweetId)) {
                foundTarget = true;
                console.log(`✅ Found target tweet in final check!`);
                break;
              }
            }
            if (!foundTarget) {
              console.log(
                `⚠️ Target tweet not found. Timeline might be too large or Twitter glitched.`,
              );
              console.log(
                `💡 Recommendation: Try running the script again - it should continue from where it left off.`,
              );
            }
          }

          break;
        }
      } else {
        scrollAttempts = 0; // Reset counter if new content loaded
        lastHeight = newHeight;
      }

      // Check if we've scrolled to the bottom
      if (currentScroll >= maxScroll - 100) {
        console.log(`\n🏁 Reached bottom of profile.`);

        // Extra thorough final check for large timelines
        console.log(`🔍 Performing thorough final check...`);
        const additionalAttempts = 8; // Increased for thoroughness

        for (let j = 0; j < additionalAttempts; j++) {
          console.log(`🔍 Final attempt ${j + 1}/${additionalAttempts}...`);

          // Multiple aggressive scrolls to trigger any remaining lazy loading
          for (let k = 0; k < 4; k++) {
            await page.evaluate(() => {
              window.scrollBy(0, 400);
            });
            await sleep(600);
          }

          // Wait for content
          await sleep(2000);

          const finalCheck = await page.$$('[data-testid="tweet"]');
          console.log(
            `🔍 Final check ${j + 1}: Found ${finalCheck.length} tweets`,
          );

          if (finalCheck.length > currentTweetCount) {
            console.log(`🎉 Found more tweets! Continuing...`);
            break;
          }

          // Every few attempts, try a different scroll pattern
          if (j % 3 === 2) {
            console.log(`🔄 Trying alternative scroll pattern...`);
            await page.evaluate(() => {
              window.scrollTo({
                top: document.body.scrollHeight - 500,
                behavior: "smooth",
              });
            });
            await sleep(2000);
            await page.evaluate(() => {
              window.scrollBy(0, 1000);
            });
            await sleep(1500);
          }

          // If this is the last attempt and no new tweets found, we're done
          if (
            j === additionalAttempts - 1 &&
            finalCheck.length <= currentTweetCount
          ) {
            console.log(`✅ Thoroughly checked - no more tweets to load.`);

            // Final check for target tweet
            if (stopAtTweetId) {
              let foundTarget = false;
              const allFinalTweets = await page.$$('[data-testid="tweet"]');
              for (const tweet of allFinalTweets) {
                try {
                  const tweetId = await page.evaluate((el) => {
                    const link = el.querySelector('a[href*="/status/"]');
                    return link ? link.getAttribute("href") : null;
                  }, tweet);
                  if (tweetId && tweetId.includes(stopAtTweetId)) {
                    foundTarget = true;
                    console.log(`✅ Found target tweet in final verification!`);
                    break;
                  }
                } catch {}
              }

              if (!foundTarget) {
                console.log(
                  `⚠️ Target tweet not found even after thorough checking.`,
                );
                console.log(
                  `💡 This might be due to Twitter glitch or timeline being too large.`,
                );
                console.log(
                  `💡 Try running the script again - it should continue from current position.`,
                );
              }
            }

            break;
          }
        }
        break;
      }
    }

    console.log(
      `\n🎉 Session complete! Total tweets processed: ${processedTweets}`,
    );
    return {
      name: profileName,
      success: true,
      tweetsProcessed: processedTweets,
      processedUsernames: Array.from(processedTweetUsernames),
      processedLinks: Array.from(processedLinks),
    };
  } catch (err) {
    console.error(`🔥 Error with ${profileName}:`, err.message);
    return { name: profileName, success: false, reason: err.message };
  } finally {
    try {
      console.log(`\n🔧 Closing browser...`);
      await browser.close();
    } catch {}
  }
}

// ================== LOGIN FLOW ==================
async function checkAlreadyLoggedIn(profileDir) {
  const browser = await puppeteer.launch({
    headless: true,
    userDataDir: profileDir,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });
  try {
    const page = await browser.newPage();
    await page.goto("https://x.com/home", { waitUntil: "networkidle2" });
    const logged = await isLoggedIn(page);
    return logged;
  } catch {
    return false;
  } finally {
    await browser.close();
  }
}

async function manualLogin(profileDir, profileName) {
  console.log(`\n⚙️ Manual login for: ${profileName}`);

  // Clear Chrome session files BEFORE launching to prevent tab restore
  clearChromeSession(profileDir);

  const browser = await puppeteer.launch({
    headless: HEADLESS,
    userDataDir: profileDir,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--start-maximized",
      "--disable-blink-features=AutomationControlled",
      "--disable-infobars",
      "--mute-audio",
      "--no-first-run",
      "--no-default-browser-check",
    ],
  });

  try {
    // CRITICAL FIX: Wait for Chrome to restore tabs from previous session
    // Chrome needs time to load tabs, so we retry checking for X.com tab
    console.log(
      `⏳ Waiting for Chrome to restore tabs from previous session...`,
    );

    let xTab = null;
    let pages = [];
    let retries = 0;
    const maxRetries = 5;

    // Retry loop to find X.com tab with delays between attempts
    while (retries < maxRetries && !xTab) {
      pages = await browser.pages();

      // Identify X.com tabs vs blank tabs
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
        // Close all blank tabs
        for (const tab of blankTabs) {
          try {
            await tab.close();
          } catch (e) {
            // Ignore errors closing tabs
          }
        }
        break;
      }

      // X tab not found, wait and retry
      retries++;
      if (retries < maxRetries) {
        console.log(
          `⏳ No X.com tab found yet, retrying in 1s... (${retries}/${maxRetries})`,
        );
        await sleep(1000); // Wait 1 second before retry
      }
    }

    // Close all extra blank tabs if any remain
    let blankTabs = [];
    for (let i = 0; i < pages.length; i++) {
      try {
        const url = pages[i].url();
        if (url === "about:blank" || url.includes("chrome://")) {
          blankTabs.push(pages[i]);
        }
      } catch (e) {
        blankTabs.push(pages[i]);
      }
    }

    for (const tab of blankTabs) {
      try {
        await tab.close();
      } catch (e) {
        // Ignore errors closing tabs
      }
    }

    let page = xTab || (await browser.pages())[0]; // Use X tab if found, otherwise first page

    // CRITICAL: Bring the correct tab to focus and verify it's active
    try {
      await page.bringToFront();
      await sleep(200); // Give it a moment to activate
    } catch (e) {
      console.log(`⚠️ Could not bring tab to front, continuing anyway...`);
    }

    // CRITICAL FIX: Check where we are BEFORE redirecting to tweet URL
    // If we're on a blank tab, switch to X tab; if X tab, we're good to go
    let currentUrl = page.url();
    console.log(`🔍 Current tab URL: ${currentUrl}`);

    // Check if we're on a blank page or chrome:// page
    if (currentUrl === "about:blank" || currentUrl.includes("chrome://")) {
      console.log(`⚠️ We're on a blank tab! Checking for X tab...`);

      // If we found an X tab earlier, switch to it
      if (xTab) {
        console.log(`✅ Found X tab, switching to it...`);
        page = xTab;
        await page.bringToFront();
        await sleep(200);
        currentUrl = page.url();
        console.log(`✅ Switched to X tab: ${currentUrl}`);
      } else {
        console.log(
          `⚠️ No X tab found after ${maxRetries} retries, will navigate current tab to X.com`,
        );
      }
    } else if (
      currentUrl.includes("x.com") ||
      currentUrl.includes("twitter.com")
    ) {
      console.log(`✅ Already on X.com tab, good to go!`);
    } else {
      console.log(`⚠️ Unknown tab type, current URL: ${currentUrl}`);
    }

    await page.goto("https://x.com/home", { waitUntil: "networkidle2" });
    console.log("⚠️ Please log in manually in the opened browser...");
    const confirmed = await askYesNo(
      `✅ Have you completed login for ${profileName}?`,
    );
    if (!confirmed) {
      console.log(`❌ Skipping ${profileName} — login not done.`);
      return { name: profileName, success: false };
    }
    console.log(`✅ Login confirmed for ${profileName}.`);
    return { name: profileName, success: true };
  } catch (err) {
    console.error(`🔥 Login error for ${profileName}:`, err.message);
    return { name: profileName, success: false, reason: err.message };
  } finally {
    try {
      await browser.close();
    } catch {}
  }
}

// ================== LEFT OUT FIXER (main account) ==================
// The main account (owner of the end/stop url) un-retweets + re-retweets the
// left out posts so they jump to the top of its reposts list (above the stop
// marker), so the alts pick them up when they rerun from the beginning.

// Thrown when a post can't be acted on at all (deleted post, suspended
// account, tweet never renders) — the fix pass skips that link and moves on
// instead of erroring out of the whole round.
class SkipLinkError extends Error {}

// Find an action icon (retweet / unretweet / ...) on the MAIN tweet only —
// scoping to the first article so replies below never get clicked
async function findMainIcon(page, which) {
  const main = (await page.$$('[role="article"], [data-testid="tweet"]'))[0];
  if (!main) return null;
  return (
    (await main.$(`div[data-testid="${which}"]`)) ||
    (await main.$(`button[data-testid="${which}"]`))
  );
}

// teletwit-style click that works for ANY tweet size: on big tweets (images,
// videos, long text) the action bar often renders BELOW the viewport, so a
// blind click does nothing. Scroll the icon into view first, verify it is
// actually intersecting the viewport, then click — with a plain JS click as
// fallback and a few attempts, since the layout keeps shifting while the
// page renders.
async function clickIconRobust(page, which, attempts = 3) {
  const selectors = [
    `div[data-testid="${which}"]`,
    `button[data-testid="${which}"]`,
  ];

  for (let attempt = 1; attempt <= attempts; attempt++) {
    // Preferred: locate on the MAIN tweet, scroll into view, verify, click
    try {
      const tweets = await page.$$('[role="article"], [data-testid="tweet"]');
      const mainTweet = tweets[0];
      if (mainTweet) {
        for (const selector of selectors) {
          try {
            const el = await mainTweet.$(selector);
            if (el) {
              await el.scrollIntoViewIfNeeded();
              await sleep(100); // small delay after scroll
              if (!(await el.isIntersectingViewport())) continue;
              await el.click();
              return true;
            }
          } catch (e) {
            // selector error — try the next one
          }
        }
      }
    } catch (e) {
      // fall through to the JS fallback
    }

    // Fallback: force the click from inside the page (lands even when
    // puppeteer's real-mouse click can't reach the element)
    try {
      const clicked = await page.evaluate((selArray) => {
        const tweets = document.querySelectorAll(
          '[role="article"], [data-testid="tweet"]',
        );
        const mainTweet = tweets[0];
        if (!mainTweet) return false;
        for (const selector of selArray) {
          const element = mainTweet.querySelector(selector);
          if (element) {
            element.click();
            return true;
          }
        }
        return false;
      }, selectors);
      if (clicked) return true;
    } catch (e) {
      // fallback failed — retry
    }

    await sleep(800);
  }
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
      const a = document.querySelector(
        '[data-testid="tweet"], [role="article"]',
      );
      return !!(a && a.querySelector(`[data-testid="${t}"]`));
    }, testid);
    if (ok === want) return true;
    await sleep(500);
  }
  return false;
}

// One URL, full completion, verified:
// click icon (size-proof) → click the VISIBLE menu item → verify the flip.
// A missing icon / missing tweet = SkipLinkError (skip that link); a click
// that didn't take effect = normal error (link failed, pass moves on).
async function undoAndRetweet(page, label) {
  try {
    await page.waitForSelector('[data-testid="tweet"], [role="article"]', {
      timeout: 20000,
    });
  } catch (e) {
    // Tweet never rendered — deleted post, suspended account, etc.
    throw new SkipLinkError("post page never rendered (deleted?)");
  }
  await sleep(3000);

  // ---------- STEP 1: UNRETWEET (if retweeted) ----------
  const unretweetBtn = await findMainIcon(page, "unretweet");
  if (unretweetBtn) {
    if (!(await clickIconRobust(page, "unretweet")))
      throw new Error("could not click unretweet icon");
    await sleep(1000);

    const item = await getVisibleMenuItem(page);
    if (!item) {
      // Close the overlay so it can't block the next clicks, then fail
      await page.keyboard.press("Escape").catch(() => {});
      throw new Error("undo menu did not open");
    }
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
  let retweetFound = false;
  for (let i = 0; i < 20 && !retweetFound; i++) {
    retweetFound = !!(await findMainIcon(page, "retweet"));
    if (!retweetFound) await sleep(500);
  }
  if (!retweetFound)
    throw new SkipLinkError("retweet icon not found (post deleted?)");

  if (!(await clickIconRobust(page, "retweet")))
    throw new Error("could not click retweet icon");
  await sleep(1000);

  const item = await getVisibleMenuItem(page);
  if (!item) {
    await page.keyboard.press("Escape").catch(() => {});
    throw new Error("repost menu did not open");
  }
  console.log(`   menu opened → ${item.testid} — clicking`);
  await page.mouse.click(item.x, item.y);

  // GATE: the unretweet button MUST appear, or this URL is not done
  if (!(await waitForBtn(page, "unretweet", true, 10000))) {
    throw new Error("repost did not take effect");
  }

  console.log(`🔁 ${label}: unretweeted + retweeted ✔ (back on top)`);
  return true;
}

// Post links that were NOT processed by every successful account
function computeLeftoutLinks(results) {
  const active = results.filter(
    (r) => r.success && Array.isArray(r.processedLinks),
  );
  const total = active.length;
  if (total === 0) return [];

  const stopId = STOP_AT_TWEET_URL?.match(/status\/(\d+)/)?.[1] || null;

  const counts = new Map();
  for (const r of active) {
    for (const link of r.processedLinks) {
      counts.set(link, (counts.get(link) || 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .filter(([link, count]) => {
      if (count >= total) return false;
      if (stopId && link.includes(`/status/${stopId}`)) return false;
      return true;
    })
    .map(([link]) => link);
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

  let pages = [];
  try {
    pages = await browser.pages();
  } catch {
    pages = [];
  }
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

// Navigate with one recovery retry: if the tab/session died mid-navigation
// ("Session closed", "Target closed", "detached"...), grab a fresh usable
// page and try again instead of blowing up the whole fix pass.
async function safeGoto(browser, page, url, label, timeoutMs = 60000) {
  try {
    await page.goto(url, { waitUntil: "networkidle2", timeout: timeoutMs });
    return page;
  } catch (e) {
    if (!/session closed|target closed|detached/i.test(e.message)) throw e;
    console.log(`♻️ ${label}: tab died during navigation — recovering...`);
    const fresh = await acquirePage(browser, null);
    await fresh.goto(url, {
      waitUntil: "networkidle2",
      timeout: timeoutMs,
    });
    return fresh;
  }
}

// Main account pass: repost own end url first, then the left out posts one by one
async function fixLeftouts(leftoutLinks) {
  const mainDir = getProfileDir(MAIN_ACCOUNT_NAME);
  clearChromeSession(mainDir);

  console.log(
    `\n🛠️ MAIN ACCOUNT @${MAIN_ACCOUNT_NAME}: fixing ${leftoutLinks.length} left out post(s)...`,
  );

  const browser = await puppeteer.launch({
    headless: HEADLESS,
    userDataDir: mainDir,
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
    let page = await acquirePage(browser, null);
    page = await safeGoto(browser, page, "https://x.com/home", "home", 80000);
    await sleep(2000);

    // Main account should already be logged in — but wait for manual login if not
    if (!(await isLoggedIn(page))) {
      await sendToDiscord(
        `⚠️ Main account @${MAIN_ACCOUNT_NAME} is NOT logged in — please log in manually in the opened Chrome window.`,
      );
      let attempts = 0;
      while (!(await isLoggedIn(page)) && attempts < 20) {
        attempts++;
        console.log(
          `⚠️ @${MAIN_ACCOUNT_NAME} not logged in. Waiting for manual login... (${attempts}/20)`,
        );
        await sleep(30000);
      }
      if (!(await isLoggedIn(page))) {
        console.log(`❌ Main account still not logged in — aborting fix pass.`);
        await sendToDiscord(
          `❌ Main account not logged in — left out posts were NOT fixed.`,
        );
        return false;
      }
    }
    console.log(`✅ @${MAIN_ACCOUNT_NAME} is logged in — fixing...`);

    // Step 1: repost own end url first — MUST complete before anything else
    if (STOP_AT_TWEET_URL) {
      console.log(
        `📍 Step 1: unretweet + retweet own end url: ${STOP_AT_TWEET_URL}`,
      );
      let endOk = false;
      try {
        updateStatus({ fixStep: "end url" });
        page = await acquirePage(browser, page);
        page = await safeGoto(browser, page, STOP_AT_TWEET_URL, "end url");
        endOk = await undoAndRetweet(page, "end url");
      } catch (e) {
        console.log(`❌ End url: ${e.message}`);
      }

      // End url repost keeps the stop marker BELOW the fixed posts. If it
      // fails we don't abort — the fixed posts float to the top anyway.
      if (!endOk) {
        console.log(
          `⚠️ End url could not be reposted — continuing with the left out posts anyway.`,
        );
      }
      await sleep(1500);
    }

    // Step 2: left out posts one by one — each must FULLY complete before the next
    let fixedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;
    for (let i = 0; i < leftoutLinks.length; i++) {
      const link = leftoutLinks[i];
      console.log(`\n📍 Fixing post ${i + 1}/${leftoutLinks.length}: ${link}`);

      let ok = false;
      let skipped = false;
      const open = async () => {
        updateStatus({ fixStep: `post ${i + 1}/${leftoutLinks.length}` });
        page = await safeGoto(browser, page, link, `post ${i + 1}`);
        ok = await undoAndRetweet(page, `post ${i + 1}`);
      };

      try {
        page = await acquirePage(browser, page);
        await open();
      } catch (e) {
        // If the tab detached/closed, recover once — never reload-spam
        if (/detached|target closed|session closed/i.test(e.message)) {
          console.log(`♻️ Tab was lost — recovering...`);
          try {
            page = await acquirePage(browser, page);
            await open();
          } catch (e2) {
            if (e2 instanceof SkipLinkError) {
              skipped = true;
              console.log(`⏭️ post ${i + 1}: ${e2.message}`);
            } else {
              console.log(`❌ post ${i + 1}: ${e2.message}`);
            }
          }
        } else if (e instanceof SkipLinkError) {
          skipped = true;
          console.log(`⏭️ post ${i + 1}: ${e.message}`);
        } else {
          console.log(`❌ post ${i + 1}: ${e.message}`);
        }
      }

      if (ok) {
        fixedCount++;
        await sleep(1500 + Math.floor(Math.random() * 1000));
      } else if (skipped) {
        // Post can't be acted on (deleted / buttons never appear)
        skippedCount++;
        console.log(
          `⏭️ post ${i + 1} skipped — moving to the next link.`,
        );
      } else {
        // NEVER stop the pass on one bad link — log it and move on; it
        // retries in the next fix round
        failedCount++;
        console.log(
          `⏭️ post ${i + 1} failed — moving to the next link (will retry next round).`,
        );
      }
    }

    console.log(
      `\n✅ Main account fix pass: ${fixedCount}/${leftoutLinks.length} fixed` +
        (skippedCount ? `, ${skippedCount} skipped (deleted)` : "") +
        (failedCount ? `, ${failedCount} failed` : "") +
        `.`,
    );
    await sendToDiscord(
      `🛠️ Main account fix pass: ${fixedCount}/${leftoutLinks.length} fixed` +
        (skippedCount ? ` | ⏭️ deleted: ${skippedCount}` : "") +
        (failedCount
          ? ` | ⚠️ failed: ${failedCount} (retry next round)`
          : "") +
        (fixedCount > 0
          ? `\n🔄 Restarting alts from the beginning...`
          : `\n🔁 Nothing fixed — retrying the fix pass directly.`),
    );
    // Return how many posts actually got fixed — the caller reruns the alts
    // only when that number is > 0 (0 fixed → a rerun would do nothing)
    return fixedCount;
  } catch (err) {
    console.error(`🔥 Error in fixLeftouts:`, err.message);
    return false;
  } finally {
    try {
      await browser.close();
    } catch {}
  }
}

// ================== MAIN ==================
async function runScript(globalUsernames) {
  const results = [];

  if (REGISTER_MODE) {
    // Sequential execution for register mode (requires manual interaction)
    console.log("\n📝 REGISTER MODE: Processing accounts sequentially...\n");
    for (const name of ACCOUNT_NAMES) {
      const dir = getProfileDir(name);
      const logged = await checkAlreadyLoggedIn(dir);
      if (logged) {
        console.log(`✅ ${name} already logged in — skipping registration.`);
        results.push({ name, success: true, mode: "register" });
        continue;
      }
      const r = await manualLogin(dir, name);
      results.push({ ...r, mode: "register" });
    }
  } else {
    // Parallel execution for action mode (2 at a time side by side)
    console.log(
      "\n⚡ ACTION MODE: Processing accounts in parallel (2 at a time)...\n",
    );

    // How many accounts run at the same time (controller: Concurrency setting)
    const CONCURRENCY = cliArgs.concurrency || 4;
    const totalBatches = Math.ceil(ACCOUNT_NAMES.length / CONCURRENCY);
    for (let i = 0; i < ACCOUNT_NAMES.length; i += CONCURRENCY) {
      const batch = ACCOUNT_NAMES.slice(i, i + CONCURRENCY);
      const batchNo = Math.floor(i / CONCURRENCY) + 1;
      console.log(`\n🔄 Processing batch: ${batch.join(", ")}`);

      updateStatus({
        phase: "alts",
        batch: batchNo,
        totalBatches,
        batchAccounts: batch.join(", "),
        doneCount: results.filter((r) => r.success).length,
        failedCount: results.filter((r) => !r.success).length,
        remainingCount: ACCOUNT_NAMES.length - results.length,
      });

      const batchResults = await Promise.all(
        batch.map(async (name, batchIndex) => {
          const accountIndex = i + batchIndex;
          const dir = getProfileDir(name);

          // Add staggered delay for second account to avoid conflicts
          if (batchIndex === 1) {
            console.log(
              `⏳ Staggering ${name} by 3 seconds to avoid conflicts...`,
            );
            await sleep(3000);
          }

          // batchSlot determines position: 0=left, 1=right
          return await processProfile(dir, name, accountIndex, batchIndex);
        }),
      );

      results.push(...batchResults.map((r) => ({ ...r, mode: "action" })));
      console.log(`\n✅ Batch complete: ${batch.join(", ")}`);

      updateStatus({
        batch: batchNo,
        totalBatches,
        batchAccounts: batch.join(", "),
        doneCount: results.filter((r) => r.success).length,
        failedCount: results.filter((r) => !r.success).length,
        remainingCount: ACCOUNT_NAMES.length - results.length,
      });
    }
  }

  rl.close();
  console.log("\n================== SUMMARY ==================");

  // Collect successful accounts
  const successfulAccounts = [];
  const failedAccounts = [];

  for (const r of results) {
    if (r.success) {
      console.log(
        `✅ @${r.name} (${r.mode}) — Success${r.tweetsProcessed ? ` - ${r.tweetsProcessed} tweets processed` : ""}`,
      );
      successfulAccounts.push(`@${r.name}`);

      // Add all usernames collected from this account to the global Set
      if (r.processedUsernames && r.processedUsernames.length > 0) {
        r.processedUsernames.forEach((username) => {
          globalUsernames.add(username); // Automatically handles duplicates
        });
      }
    } else {
      console.log(`⚠️ @${r.name} (${r.mode}) — Failed: ${r.reason || ""}`);
      failedAccounts.push(`@${r.name}`);
    }
  }

  console.log("=============================================");

  // Display failed accounts if any
  if (failedAccounts.length > 0) {
    console.log("\n❌ FAILED ACCOUNTS:");
    console.log(`📋 ${failedAccounts.join(", ")}`);
  }

  // Display all usernames whose tweets were processed (GOT section)
  if (globalUsernames.size > 0) {
    // Extract username from PROFILE_URL to exclude it
    const profileUsername = PROFILE_URL.match(/x\.com\/([^\/]+)/)?.[1] || "";

    // Remove profile owner username from the list and display others
    const otherUsernames = Array.from(globalUsernames).filter((username) => {
      const nameWithoutAt = username.replace("@", "");
      return nameWithoutAt !== profileUsername;
    });

    console.log("\nGOT");
    console.log(); // Empty line after GOT
    otherUsernames.forEach((username) => {
      console.log(username);
    });
    console.log(); // Empty line after usernames
    console.log(`total: ${otherUsernames.length}`);

    // Send report to Discord
    // Send usernames first
    const usernamesMessage = `${otherUsernames.join("\n")}`;
    await sendToDiscord(usernamesMessage);

    // Send total separately
    const totalMessage = `total: ${otherUsernames.length}`;
    await sendToDiscord(totalMessage);
  }

  // ================== LEFT OUT (need repeat) ==================
  // Participant usernames that were NOT processed by every successful account
  // (e.g. added while the bot was already running, so earlier batches missed them)
  const activeAccounts = results.filter(
    (r) => r.success && Array.isArray(r.processedUsernames),
  );
  const totalAccounts = activeAccounts.length;

  if (totalAccounts > 0) {
    const profileUsername = PROFILE_URL.match(/x\.com\/([^\/]+)/)?.[1] || "";

    // Count how many accounts processed each username
    const usernameAccountCounts = new Map();
    for (const r of activeAccounts) {
      for (const username of r.processedUsernames) {
        usernameAccountCounts.set(
          username,
          (usernameAccountCounts.get(username) || 0) + 1,
        );
      }
    }

    const leftOut = Array.from(usernameAccountCounts.entries())
      .filter(([username, count]) => {
        const nameWithoutAt = username.replace("@", "").toLowerCase();
        return (
          count < totalAccounts &&
          nameWithoutAt !== profileUsername.toLowerCase()
        );
      })
      .sort((a, b) => a[1] - b[1]) // least processed first
      .map(([username, count]) => `${username} (${count}/${totalAccounts})`);

    if (leftOut.length > 0) {
      console.log("\n⏳ LEFT OUT (need repeat):");
      leftOut.forEach((line) => console.log(line));

      const leftOutMessage = `left out (need repeat):\n${leftOut.join("\n")}`;
      await sendToDiscord(leftOutMessage);
    } else {
      console.log("\n✅ All usernames were processed by every account.");
    }
  }

  console.log("\n=============================================\n");

  return results;
}

// Main execution with repeat functionality
(async () => {
  let iteration = 0;

  // Persistent Set to collect ALL usernames across all iterations (no duplicates)
  const globalUsernames = new Set();

  // AUTO FIX ON → the fix loop IS the repetition (alts rerun until the left
  // out count hits zero), so the repeat count is ignored.
  // AUTO FIX OFF → old behavior: the repeat count drives how many rounds run.
  const shouldRepeat = REPEAT_COUNT > 0;
  const maxIterations = AUTO_FIX ? 1 : shouldRepeat ? REPEAT_COUNT : 1;

  while (iteration < maxIterations) {
    iteration++;
    const isRepeatMode = shouldRepeat && maxIterations > 1;
    const roundMessage = `\n🚀 ITERATION ${iteration}/${maxIterations}${isRepeatMode ? " (REPEAT MODE)" : ""}\n=============================================\n`;
    console.log(roundMessage);

    // 🔁 FIX LOOP: run alts → fix left out posts with main account → rerun alts,
    // until the left out count reaches zero (or the safety cap is hit)
    let fixRound = 0;

    updateStatus({
      iteration,
      maxIterations,
      phase: "alts",
      leftout: 0,
      fixRound: 0,
    });

    while (true) {
      const results = await runScript(globalUsernames);

      // Generate simple summary of this round
      const successful = results
        .filter((r) => r.success)
        .map((r) => `@${r.name}`);
      const failed = results.filter((r) => !r.success).map((r) => `@${r.name}`);

      let roundSummary = "";

      if (failed.length > 0) {
        roundSummary += `❌ ${failed.join(", ")}\n\n`;
      }

      if (successful.length > 0) {
        roundSummary += `✅ ${successful.join(", ")}\n\n`;
      }

      roundSummary += `📊 ${successful.length}/${ACCOUNT_NAMES.length}`;

      // Send simple summary
      await sendToDiscord(roundSummary);

      // Left out POST LINKS (not processed by every successful account)
      const leftoutLinks = computeLeftoutLinks(results);
      updateStatus({ leftout: leftoutLinks.length, phase: "checking" });

      if (leftoutLinks.length === 0) {
        console.log(
          `\n✅ LEFT OUT IS ZERO — every post processed by every account!`,
        );
        updateStatus({ phase: "complete", leftout: 0 });
        await sendToDiscord(
          `✅ Left out: 0 — all posts processed by every account.`,
        );
        break;
      }

      // AUTO FIX OFF → old behavior: left outs were just reported, stop here
      if (!AUTO_FIX) {
        console.log(
          `\n⏹️ AUTO LEFTOUT FIX is OFF — left out posts reported, NOT fixed (old behavior).`,
        );
        await sendToDiscord(
          `⏹️ Auto Leftout Fix is OFF — ${leftoutLinks.length} post(s) left out (reported only).`,
        );
        break;
      }

      fixRound++;
      updateStatus({
        phase: "fixing",
        fixRound,
        maxFixRounds: MAX_FIX_ROUNDS,
        leftout: leftoutLinks.length,
        fixStep: "starting",
      });
      if (fixRound > MAX_FIX_ROUNDS) {
        console.log(
          `\n⚠️ Max fix rounds (${MAX_FIX_ROUNDS}) reached — ${leftoutLinks.length} post(s) still left out.`,
        );
        await sendToDiscord(
          `⚠️ Max fix rounds reached — ${leftoutLinks.length} post(s) still left out.`,
        );
        break;
      }

      console.log(
        `\n⏳ ${leftoutLinks.length} post(s) left out — main account fixing them (round ${fixRound}/${MAX_FIX_ROUNDS})...`,
      );
      await sendToDiscord(
        `🛠️ ${leftoutLinks.length} post(s) left out — main account is fixing them (round ${fixRound}/${MAX_FIX_ROUNDS}):\n${leftoutLinks.join("\n")}`,
      );

      const fixFixedCount = await fixLeftouts(leftoutLinks);

      // Hard failure (e.g. main not logged in) — don't loop forever
      if (fixFixedCount === false) break;

      if (fixFixedCount > 0) {
        console.log(`\n🔄 Restarting alts from the beginning...`);
      } else {
        // Nothing was fixed, so nothing new sits above the stop marker —
        // rerunning the alts would hit the end url immediately and process
        // nothing. Retry the fix pass directly instead.
        console.log(
          `\n🔁 Nothing fixed — retrying the fix pass directly (rerunning alts now would do nothing).`,
        );
      }
    }

    // Check if we've completed all iterations
    if (iteration >= maxIterations) {
      console.log(
        `✅ Script completed. Ran ${iteration} time${iteration > 1 ? "s" : ""}.`,
      );
      break;
    }

    console.log(
      `\n🔄 REPEAT mode is enabled. Starting iteration ${iteration + 1}/${maxIterations} in 1 minute...`,
    );
    console.log("Press Ctrl+C to stop the script.\n");

    // Wait 1 minute (60 seconds) before repeating
    await sleep(60000);

    // Recreate readline interface for next iteration
    const rl_new = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    // Update global rl for next iteration
    global.rl = rl_new;
  }
})();

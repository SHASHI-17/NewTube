import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import fs from "fs";
import path from "path";
import {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Events,
  MessageFlags,
} from "discord.js";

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
  "adore",
  // "orange",
  "bluemoon",
  "karna",
  "hibye",
  "inyvix",
];

const HEADLESS = false;
const SLEEP_MS = 1500; // Match teletwit.js exactly
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// ================== CONFIGURATION TIMER ==================
// Set to true to enable timer before redirecting to tweet URL (allows manual data saver setup)
// Set to false to skip timer and redirect immediately
const ENABLE_CONFIG_TIMER = false;
const CONFIG_TIMER_SECONDS = 15; // How long to wait before redirecting to tweet URL (in seconds)

// Discord Configuration
// ⚠️ Reset this token in the Developer Portal (it was shared in chat):
const DISCORD_BOT_TOKEN =
  "MTU1NTU1Njg2MjAzMDY1MTQ3Ng.GieUUE.U2ZLUFZlHwNXZGgyI7k02OVmXibVsz1czXp5Eg";

// Discord USER IDs allowed to use the bot.
// 👉 Start with the list EMPTY: run the bot, send any message in your server,
//    and the bot prints your ID in this console. Paste it below, restart.
const AUTHORIZED_USER_IDS = [
  "1511426464220844281",
];

if (!DISCORD_BOT_TOKEN) {
  console.error("❌ DISCORD_BOT_TOKEN not configured");
  process.exit(1);
}

if (!AUTHORIZED_USER_IDS || AUTHORIZED_USER_IDS.length === 0) {
  console.log(
    "⚠️ AUTHORIZED_USER_IDS is empty.\n" +
      "   1) Send any message in your Discord server\n" +
      "   2) Copy the ID the bot prints in this console\n" +
      "   3) Paste it into AUTHORIZED_USER_IDS and restart",
  );
}

// ================== DISCORD BOT SETUP ==================
// Unlike Telegram (polling), Discord PUSHES events to us over a WebSocket.
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // ⚠️ must ALSO be enabled in the Developer Portal → Bot → Privileged Gateway Intents
  ],
});

// ================== GLOBAL ERROR HANDLERS ==================
// Handle uncaught exceptions to prevent process crashes
process.on("uncaughtException", (err) => {
  console.error("❌ Uncaught Exception:", err.message);
  console.error("Stack:", err.stack);
  // Don't exit - keep the bot running
});

// Handle unhandled promise rejections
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

// ================== QUOTES ==================
const QUOTES = [
  "No means no, and yes means yes. Consent is everything.",
  "Your body, your rules. No one has the right to violate you.",
  "Survivors are not victims. They are fighters, warriors, and heroes.",
  "Sexual violence is never the survivor's fault. Never.",
  "Believe survivors. Listen to survivors. Support survivors.",
  "Consent must be enthusiastic, ongoing, and freely given.",
  "No one asks for sexual assault. No one deserves it.",
  "Silence is not consent. Only yes is consent.",
  "Your body is your sanctuary. No one has the right to invade it.",
  "Rape culture ends when we stop making excuses for perpetrators.",
  "Survivors deserve justice, healing, and unconditional support.",
  "Consent is not just about sex. It's about respect and autonomy.",
  "No amount of alcohol, clothing, or behavior justifies sexual violence.",
  "Survivors are not 'damaged goods.' They are resilient human beings.",
  "Teaching consent is not just for women. It's for everyone.",
  "The only person responsible for sexual assault is the perpetrator.",
  "Survivors don't owe anyone their story or their silence.",
  "Support survivors. Believe survivors. End sexual violence.",
  "Consent is a continuous conversation, not a one-time agreement.",
  "Your body belongs to you. Period. End of discussion.",
  "Sexual violence is a crime. Period. No exceptions.",
  "Survivors deserve to be heard, believed, and supported.",
  "No one has the right to touch you without your enthusiastic consent.",
  "Teaching boys to respect boundaries is as important as teaching girls to set them.",
  "Survivors are not defined by what happened to them.",
  "Consent is sexy. Violation is a crime.",
  "No always means no. Yes only means yes when it's freely given.",
  "Survivors don't owe anyone forgiveness or closure.",
  "Your body is not public property. It's yours alone.",
  "End rape culture. Start believing survivors.",
  "Consent is not ambiguous. It's clear, ongoing, and revocable.",
  "Your boundaries are valid. Your 'no' is enough.",
  "Survivors reclaim their power every single day.",
  "Consent cannot be assumed. It must be explicitly given.",
  "No one is entitled to access to your body.",
  "Survivors deserve safe spaces to heal and grow.",
  "Sexual violence is about power, never about desire.",
  "Teach consent early, teach consent often.",
  "Survivors' stories matter. Their truth matters.",
  "No one has the right to pressure or coerce you.",
  "Your comfort zone should never be violated.",
  "Consent education is violence prevention.",
  "Survivors are stronger than their darkest moments.",
  "No always means no, regardless of relationship status.",
  "Your body is not permission. Your presence is not consent.",
  "Believing survivors is an act of justice.",
  "Consent is not a gray area. It's black and white.",
  "Survivors don't owe you explanations.",
  "No amount of previous consent gives anyone ongoing rights.",
  "Your safety matters more than anyone's discomfort.",
  "Survivors heal at their own pace, on their own terms.",
  "Consent must be given without pressure or manipulation.",
  "No one is entitled to sex. No exceptions.",
  "Survivors deserve resources, support, and validation.",
  "Teaching consent is teaching respect for human dignity.",
  "Your body is not a playground for others.",
  "Consent cannot be given when someone is incapacitated.",
  "Survivors are not responsible for preventing their own assault.",
  "No one has the right to make you feel unsafe.",
  "Consent is about mutual respect and care.",
  "Survivors' healing journey is their own to navigate.",
  "No amount of money or status gives anyone the right to violate.",
  "Your comfort and safety are non-negotiable.",
  "Consent must be informed, enthusiastic, and revocable.",
  "Survivors deserve to feel safe in their own skin.",
  "No one is entitled to your time, attention, or body.",
  "Teaching boundaries is teaching self-worth.",
  "Survivors reclaim their voice, their power, their life.",
  "Consent is the foundation of healthy relationships.",
  "No means no. Yes means yes. Everything else is no.",
  "Survivors are not alone. They are surrounded by support.",
  "Your body autonomy is absolute and non-negotiable.",
  "Consent cannot be coerced, pressured, or manipulated.",
  "Survivors deserve to be believed without question.",
  "No one has the right to cross your boundaries.",
  "Your safety is more important than anyone's feelings.",
  "Consent education saves lives.",
  "Survivors are not statistics. They are human beings.",
  "No one is entitled to sexual access to anyone.",
  "Your body is not up for debate or discussion.",
  "Consent must be clear, conscious, and continuous.",
  "Survivors deserve to thrive, not just survive.",
  "No one has the right to invalidate your experience.",
  "Consent is about communication, not assumption.",
  "Survivors' resilience is their superpower.",
  "Your comfort matters. Your safety matters. You matter.",
  "Teaching consent creates a culture of respect.",
  "Survivors are the experts of their own experience.",
  "No one has the right to use your body without permission.",
  "Consent is not a favor. It's a fundamental right.",
  "Survivors deserve justice, validation, and peace.",
  "Your boundaries are sacred. Respect them.",
  "Consent is about equality, not entitlement.",
  "Survivors heal, grow, and reclaim their power.",
  "No one is entitled to sexual access under any circumstances.",
  "Your body is yours alone. Always has been, always will be.",
  "Consent education is violence prevention education.",
  "Survivors deserve to be heard without judgment.",
  "No one has the right to make you feel guilty for saying no.",
  "Consent is the minimum requirement for any sexual activity.",
  "Survivors are not broken. They are healing and whole.",
  "Your comfort zone is your right to defend.",
  "Consent must be given freely, without fear or pressure.",
  "Survivors' voices deserve to be amplified.",
  "No one is entitled to your body, ever, under any condition.",
  "Your safety is not negotiable.",
  "Consent is about respect, not conquest.",
  "Survivors deserve to feel proud of their survival.",
  "No one has the right to question your boundaries.",
  "Consent is clear, communicative, and compassionate.",
  "Survivors are not defined by someone else's crime.",
  "Your body autonomy is not up for discussion.",
  "Consent cannot be given under duress or fear.",
  "Survivors deserve to reclaim their narrative.",
  "No one has the right to manipulate or coerce you.",
  "Your 'no' is a complete sentence. It needs no explanation.",
  "Consent education starts with respecting children's boundaries.",
  "Survivors are warriors in their healing journey.",
  "No one is entitled to sexual attention or access.",
  "Your body is not a reward. Your presence is not consent.",
  "Consent must be explicit, not implied or assumed.",
  "Survivors deserve communities that believe and support them.",
  "No one has the right to make you feel obligated.",
  "Your comfort zone is your sacred space.",
  "Consent is about mutual pleasure and agreement.",
  "Survivors are not responsible for their perpetrator's actions.",
  "No one is entitled to touch you, ever, without clear consent.",
  "Your body is yours to control, completely and absolutely.",
  "Consent cannot be withdrawn under pressure or threat.",
  "Survivors deserve to feel safe and empowered.",
  "No one has the right to invalidate your trauma.",
  "Consent is the foundation of all healthy interactions.",
  "Survivors heal on their own timeline, at their own pace.",
  "Your boundaries deserve to be respected without question.",
  "Consent must be clear, coherent, and willing.",
  "Survivors are not weak. They are incredibly strong.",
  "No one has the right to use guilt as a weapon.",
  "Your body is not for others to control or claim.",
  "Consent education creates safer communities for everyone.",
  "Survivors deserve to live without fear and shame.",
  "No one is entitled to sexual access, regardless of relationship.",
  "Your safety is worth more than anyone's convenience.",
  "Consent is about communication, clarity, and care.",
  "Survivors are not alone in their healing journey.",
  "No one has the right to minimize your experience.",
  "Your comfort and safety are fundamental rights.",
  "Consent must be enthusiastic, not just absent of refusal.",
  "Survivors deserve to be believed without hesitation.",
  "No one is entitled to access to your body, ever.",
  "Your body autonomy is absolute and non-debatable.",
  "Consent cannot be given when power dynamics are unequal.",
  "Survivors reclaim their power every single day.",
  "No one has the right to question your trauma.",
  "Your body is not a battlefield for others' desires.",
  "Consent is about equality, respect, and mutual care.",
  "Survivors deserve to thrive in their healing journey.",
  "No one is entitled to sexual attention under any circumstances.",
  "Your 'no' is powerful. Your 'yes' is precious.",
  "Consent education is essential for creating safe spaces.",
  "Survivors are not responsible for fixing rape culture.",
  "No one has the right to make you feel small or powerless.",
  "Your body is yours to love, protect, and celebrate.",
  "Consent must be given freely, joyfully, and willingly.",
  "Survivors deserve to feel proud of their resilience.",
];

function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

let shuffledQuotes = shuffleArray([...QUOTES]);
let quoteIndex = 0;

function getNextQuote() {
  if (quoteIndex >= shuffledQuotes.length) {
    shuffledQuotes = shuffleArray([...QUOTES]);
    quoteIndex = 0;
  }
  return shuffledQuotes[quoteIndex++];
}

// ================== STATE MANAGEMENT ==================
let processingState = {
  isProcessing: false,
  currentJob: null,
  currentChatId: null, // Discord user ID whose job is currently processing
  results: [],
  startTime: null,
};

// Job queue system for multiple users
let jobQueue = [];
let isQueueProcessing = false;

// Per-user cancellation tracking
let userCancellations = {};

// Conversation states (userId -> {step, url})
let userStates = {};
// User selections (userId -> array of selected actions)
let userSelections = {};
// Remember which Discord channel each user talks in (userId -> channelId)
// so progress messages go back to the right place
let userChannels = {};

// ================== DISCORD SEND HELPERS ==================
// Same role as bot.sendMessage(chatId, ...) in teletwit.js
async function botSend(chatId, payload) {
  const channelId = userChannels[chatId];
  if (!channelId) {
    console.log(`⚠️ No known channel for user ${chatId} — message skipped`);
    return null;
  }
  try {
    const channel = await client.channels.fetch(channelId);
    return await channel.send(payload);
  } catch (error) {
    console.error(`❌ Could not send message to user ${chatId}: ${error.message}`);
    return null;
  }
}

// ================== BUTTON BUILDERS ==================
// Mirrors teletwit.js inline_keyboard. Discord limit: max 5 rows,
// max 5 buttons per row — so the layout is compressed into 4 rows.
function buildActionRows(selections = []) {
  const has = (a) => selections.includes(a);
  const toggle = (id, label, selected) =>
    new ButtonBuilder()
      .setCustomId(id)
      .setLabel(selected ? `${label} ✅` : label)
      .setStyle(selected ? ButtonStyle.Success : ButtonStyle.Primary);

  return [
    new ActionRowBuilder().addComponents(
      toggle("toggle_like", "❤️ Like", has("like")),
      toggle("toggle_bookmark", "🔖 Bookmark", has("bookmark")),
      toggle("toggle_quote", "✍️ Quote", has("quote")),
      toggle("toggle_retweet", "🔁 Retweet", has("retweet")),
    ),
    new ActionRowBuilder().addComponents(
      toggle("toggle_note", "🗒️ Note", has("note")),
      toggle("toggle_undo", "↩️ Undo", has("undo")),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("select_like_bookmark")
        .setLabel("❤️🔖 Like + Bookmark")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("select_quote_retweet")
        .setLabel("✍️🔁 Quote + Retweet")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("select_all")
        .setLabel("🎯 ALL")
        .setStyle(ButtonStyle.Secondary),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("clear_all")
        .setLabel("🧹 Clear All")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("start_processing")
        .setLabel("🚀 START")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId("action_cancel")
        .setLabel("❌ Cancel")
        .setStyle(ButtonStyle.Danger),
    ),
  ];
}

// The single "START NEW JOB" row shown after cancel/completion
function startNewRow() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("start_new")
        .setLabel("🚀 START NEW JOB")
        .setStyle(ButtonStyle.Success),
    ),
  ];
}

function actionMenuPayload(url, selections) {
  const actionDisplay =
    selections.length > 0 ? selections.join(", ") : "None";
  return {
    content: `✅ URL Received!\n\n🔗 ${url}\n\nClick buttons to toggle selection:\n\n📱 Selected: ${actionDisplay}`,
    components: buildActionRows(selections),
  };
}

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
    // Handle timeout errors gracefully - assume not already X
    if (error?.message?.includes("timed out")) {
      return false;
    }
    return false;
  }
}

async function clickIfVisible(page, selectors = []) {
  try {
    const tweets = await page.$$('[role="article"], [data-testid="tweet"]');
    if (tweets.length === 0) return false;

    const mainTweet = tweets[0];

    // Try each selector on the main tweet only
    for (const selector of selectors) {
      try {
        const el = await mainTweet.$(selector);
        if (el) {
          // Scroll element into view FIRST — fixes overscroll where the
          // action bar (like/bookmark) ends up above the viewport
          await el.scrollIntoViewIfNeeded();
          await sleep(100); // Small delay after scroll

          // Then verify it is actually visible and clickable
          const isVisible = await el.isIntersectingViewport();
          if (!isVisible) continue;

          await el.click();
          return true;
        }
      } catch (e) {
        // Selector error, try next one
      }
    }

    // If normal selectors fail, try a more aggressive approach for small tweets
    try {
      const result = await page.evaluate((selArray) => {
        const tweets = document.querySelectorAll(
          '[role="article"], [data-testid="tweet"]',
        );
        if (tweets.length === 0) return false;

        const mainTweet = tweets[0];

        // Try each selector with more flexible matching
        for (const selector of selArray) {
          const element = mainTweet.querySelector(selector);
          if (element) {
            // Force click using JavaScript
            element.click();
            return true;
          }
        }
        return false;
      }, selectors);

      if (result) {
        return true;
      }
    } catch (e) {
      // Fallback click failed
    }

    return false;
  } catch (err) {
    return false;
  }
}

async function clickIfVisibleGlobal(page, selectors = []) {
  try {
    for (const selector of selectors) {
      try {
        const el = await page.$(selector);
        if (el) {
          await el.click();
          return true;
        }
      } catch (e) {
        // Selector error
      }
    }
    return false;
  } catch (err) {
    return false;
  }
}

// Smart tweet analysis function
async function analyzeTweetSize(page) {
  try {
    const analysis = await page.evaluate(() => {
      const tweets = document.querySelectorAll(
        '[role="article"], [data-testid="tweet"]',
      );
      if (tweets.length === 0) return null;

      const mainTweet = tweets[0];
      const rect = mainTweet.getBoundingClientRect();
      const height = rect.height;

      // Count various elements that affect size
      const textContent = mainTweet.querySelector('[data-testid="tweetText"]');
      const images = mainTweet.querySelectorAll('img[src*="pbs.twimg.com"]');
      const videos = mainTweet.querySelectorAll("video");
      const quotes = mainTweet.querySelectorAll('[role="article"]'); // Nested quotes
      const actions = mainTweet.querySelector('[data-testid="like"]')
        ?.parentElement?.parentElement;

      return {
        height: height,
        hasText: !!textContent,
        textLength: textContent ? textContent.textContent.length : 0,
        imageCount: images.length,
        hasVideo: videos.length > 0,
        hasQuote: quotes.length > 0,
        actionsVisible: actions ? true : false,
        viewportHeight: window.innerHeight,
        viewportWidth: window.innerWidth,
      };
    });

    return analysis;
  } catch (err) {
    console.log("Tweet analysis error:", err.message);
    return null;
  }
}

async function isAlreadyLiked(page) {
  try {
    const result = await page.evaluate(() => {
      const tweets = document.querySelectorAll(
        '[role="article"], [data-testid="tweet"]',
      );
      if (tweets.length === 0) return false;
      const mainTweet = tweets[0];

      // Check for unlike button - if present, tweet is already liked
      const unlikeBtn = mainTweet.querySelector('[data-testid="unlike"]');
      if (unlikeBtn) return true;

      // Fallback: Check for like button
      const likeBtn = mainTweet.querySelector('[data-testid="like"]');
      if (!likeBtn) return false;

      // Additional checks on like button
      const ariaLabel = (
        likeBtn.getAttribute("aria-label") || ""
      ).toLowerCase();
      if (
        ariaLabel.includes("unlike") ||
        ariaLabel.includes("liked") ||
        ariaLabel.includes("undo like")
      ) {
        return true;
      }

      return false;
    });
    return result;
  } catch (error) {
    // Handle timeout errors gracefully - assume not already X
    if (error?.message?.includes("timed out")) {
      return false;
    }
    return false;
  }
}

async function isAlreadyBookmarked(page) {
  try {
    const result = await page.evaluate(() => {
      const tweets = document.querySelectorAll(
        '[role="article"], [data-testid="tweet"]',
      );
      if (tweets.length === 0) return false;
      const mainTweet = tweets[0];

      // Check for removeBookmark button - if present, tweet is already bookmarked
      const removeBookmarkBtn = mainTweet.querySelector(
        '[data-testid="removeBookmark"]',
      );
      if (removeBookmarkBtn) return true;

      // Fallback: Check for bookmark button
      const bookmarkBtn = mainTweet.querySelector('[data-testid="bookmark"]');
      if (!bookmarkBtn) return false;

      // Additional checks on bookmark button
      const ariaLabel = (
        bookmarkBtn.getAttribute("aria-label") || ""
      ).toLowerCase();
      if (
        ariaLabel.includes("remove") ||
        ariaLabel.includes("unbookmark") ||
        ariaLabel.includes("bookmarked")
      ) {
        return true;
      }

      return false;
    });
    return result;
  } catch (error) {
    // Handle timeout errors gracefully - assume not already X
    if (error?.message?.includes("timed out")) {
      return false;
    }
    return false;
  }
}

async function isAlreadyRetweeted(page) {
  try {
    const result = await page.evaluate(() => {
      const tweets = document.querySelectorAll(
        '[role="article"], [data-testid="tweet"]',
      );
      if (tweets.length === 0) return false;
      const mainTweet = tweets[0];

      // Check for unretweet button - if present, tweet is already retweeted
      const unretweetBtn = mainTweet.querySelector('[data-testid="unretweet"]');
      if (unretweetBtn) return true;

      // Fallback: Check for retweet button
      const retweetBtn = mainTweet.querySelector('[data-testid="retweet"]');
      if (!retweetBtn) return false;

      // Additional checks on retweet button
      const ariaLabel = (
        retweetBtn.getAttribute("aria-label") || ""
      ).toLowerCase();
      if (
        ariaLabel.includes("undo") ||
        ariaLabel.includes("unretweet") ||
        ariaLabel.includes("retweeted")
      ) {
        return true;
      }

      return false;
    });
    return result;
  } catch (error) {
    // Handle timeout errors gracefully - assume not already X
    if (error?.message?.includes("timed out")) {
      return false;
    }
    return false;
  }
}

// ================== COMMUNITY NOTE RATING ==================
// The rating checkboxes to tick. X numbers the CHECKBOX_*_LABEL ids
// dynamically on every page load, so we target them by position instead:
// the 1st, 2nd, 3rd and 8th checkbox in the dialog.
const NOTE_CHECKBOX_POSITIONS = [0, 1, 2, 7];

// Click the "Rate it" button on the community note card (searched on whole page)
async function clickRateItButton(page) {
  try {
    return await page.evaluate(() => {
      // The Rate it control is rendered as role="link", not a button
      const candidates = document.querySelectorAll(
        'button, [role="button"], [role="link"]',
      );
      for (const el of candidates) {
        const txt = (el.innerText || "").trim().toLowerCase();
        const aria = (el.getAttribute("aria-label") || "").trim().toLowerCase();
        if (
          txt === "rate it" ||
          aria === "rate it" ||
          aria.includes("rate it") ||
          aria.includes("rate this note") ||
          aria.includes("rate note")
        ) {
          el.scrollIntoView({ block: "center" });
          el.click();
          return true;
        }
      }
      return false;
    });
  } catch (error) {
    return false;
  }
}

// Click the "No" option in the rating dialog
async function clickNoInRatingDialog(page) {
  try {
    return await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]');
      // Prefer the dialog; fall back to radios on the page if no dialog is open
      const candidates = dialog
        ? dialog.querySelectorAll(
            '[role="radio"], button, [role="button"], [role="menuitemradio"], [role="link"]',
          )
        : document.querySelectorAll('[role="radio"], [role="menuitemradio"]');
      for (const el of candidates) {
        const txt = (el.innerText || "").trim().toLowerCase();
        const aria = (el.getAttribute("aria-label") || "").trim().toLowerCase();
        if (txt === "no" || aria === "no") {
          el.click();
          return true;
        }
      }
      return false;
    });
  } catch (error) {
    return false;
  }
}

// Tick the rating checkboxes inside the dialog (by position, 1st/2nd/3rd/8th)
async function checkNoteRatingBoxes(page) {
  const results = {};
  for (const pos of NOTE_CHECKBOX_POSITIONS) {
    let checked = false;
    for (let attempt = 1; attempt <= 3 && !checked; attempt++) {
      try {
        checked = await page.evaluate((position) => {
          const dialog = document.querySelector('[role="dialog"]');
          const inputs = (dialog || document).querySelectorAll(
            'input[type="checkbox"]',
          );
          const input = inputs[position];
          if (!input) return false;
          if (!input.checked) {
            input.click();
          }
          if (!input.checked) {
            // Fall back to clicking the visible wrapper around the input
            const wrapper = input.closest("div");
            if (wrapper) wrapper.click();
          }
          return input.checked;
        }, pos);
      } catch (error) {
        checked = false;
      }
      if (!checked) await sleep(800);
    }
    results[`#${pos + 1}`] = checked;
  }
  return results;
}

// Best-effort submit so the rating is saved and the dialog closes
async function submitNoteRating(page) {
  try {
    return await page.evaluate(() => {
      const wanted = ["submit", "send", "done", "vote"];
      const matches = (el) => {
        const txt = (el.innerText || "").trim().toLowerCase();
        const aria = (el.getAttribute("aria-label") || "").trim().toLowerCase();
        return wanted.includes(txt) || wanted.includes(aria);
      };
      const isVisuallyDisabled = (el) =>
        (el.getAttribute("class") || "").includes("r-disabled");

      // Prefer the dialog; fall back to the whole page if no dialog is open
      const dialog = document.querySelector('[role="dialog"]');
      const candidates = (dialog || document).querySelectorAll(
        'button, [role="button"], [role="link"]',
      );

      // Pass 1: enabled Submit button
      for (const el of candidates) {
        if (
          !el.disabled &&
          el.getAttribute("aria-disabled") !== "true" &&
          !isVisuallyDisabled(el) &&
          matches(el)
        ) {
          el.click();
          return true;
        }
      }
      // Pass 2: X sometimes leaves aria-disabled on the button even when
      // the checkboxes are ticked — click it anyway
      for (const el of candidates) {
        if (!el.disabled && matches(el)) {
          el.click();
          return true;
        }
      }
      return false;
    });
  } catch (error) {
    return false;
  }
}

// Detect whether this account already rated the note ("Rate it" is gone)
async function isNoteAlreadyRated(page) {
  try {
    return await page.evaluate(() => {
      const text = (document.body.innerText || "").toLowerCase();
      const signals = [
        "you rated this note",
        "your rating has been submitted",
        "your rating was submitted",
        "thanks for your rating",
        "thanks for the feedback",
        "you already rated",
        "update your rating",
        "update rating",
      ];
      if (signals.some((s) => text.includes(s))) return true;
      // X sometimes swaps the button label to just "Rated"
      const candidates = document.querySelectorAll(
        'button, [role="button"], [role="link"]',
      );
      for (const el of candidates) {
        const txt = (el.innerText || "").trim().toLowerCase();
        if (txt === "rated") return true;
      }
      return false;
    });
  } catch (error) {
    return false;
  }
}

// Full flow: Rate it → No → tick checkboxes → submit
async function rateCommunityNote(page, profileName, accountIndex) {
  // Step 1: Click "Rate it"
  let rateClicked = false;
  for (let attempt = 1; attempt <= 3; attempt++) {
    rateClicked = await clickRateItButton(page);
    if (rateClicked) break;
    await sleep(1000);
  }
  if (!rateClicked) {
    // No "Rate it" button — either already rated by this account, or no note
    const alreadyRated = await isNoteAlreadyRated(page);
    if (alreadyRated) {
      console.log(
        `⏭️ ${profileName} already rated this community note — skipping.`,
      );
      return "already rated (skipped)";
    }
    console.log(
      `🗒️ ${profileName}: no "Rate it" button found — no community note on this tweet, skipping.`,
    );
    return "no note (skipped)";
  }
  await sleepWithJitter(1500, accountIndex);

  // Step 2: Click "No"
  let noClicked = false;
  for (let attempt = 1; attempt <= 3; attempt++) {
    noClicked = await clickNoInRatingDialog(page);
    if (noClicked) break;
    await sleep(1000);
  }
  if (!noClicked) {
    console.log(
      `⚠️ ${profileName}: could not find "No" option in rating dialog.`,
    );
    await page.keyboard.press("Escape").catch(() => {}); // Close dialog so later actions still work
    return "failed";
  }
  await sleepWithJitter(1000, accountIndex);

  // Step 3: Tick the checkboxes
  const boxResults = await checkNoteRatingBoxes(page);
  const checkedCount = Object.values(boxResults).filter(Boolean).length;
  Object.entries(boxResults).forEach(([pos, ok]) => {
    console.log(
      `${ok ? "☑️" : "⚠️"} ${profileName} checkbox ${pos}: ${ok ? "checked" : "FAILED"}`,
    );
  });
  if (checkedCount < NOTE_CHECKBOX_POSITIONS.length) {
    console.log(
      `⚠️ ${profileName}: only ${checkedCount}/${NOTE_CHECKBOX_POSITIONS.length} checkboxes ticked.`,
    );
  }
  await sleepWithJitter(800, accountIndex);

  // Step 4: Submit ONLY if every checkbox was ticked — otherwise abort
  // without submitting (close the dialog so quote/retweet still work)
  let submitted = false;
  if (checkedCount === NOTE_CHECKBOX_POSITIONS.length) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      submitted = await submitNoteRating(page);
      if (submitted) break;
      await sleep(1000);
    }
  } else {
    console.log(
      `🚫 ${profileName}: skipping submit — not all checkboxes were ticked.`,
    );
  }
  if (!submitted) {
    // Close the dialog so later actions still work
    await page.keyboard.press("Escape").catch(() => {});
  } else {
    console.log(`📤 ${profileName}: submit button clicked.`);
  }
  await sleepWithJitter(1000, accountIndex);

  return checkedCount === NOTE_CHECKBOX_POSITIONS.length ? "rated" : "failed";
}

// ================== URL VALIDATION ==================
function isValidTwitterUrl(url) {
  // No validation - accept any URL the user sends
  return true;
}

// Clean URL by removing unnecessary query parameters
function cleanTwitterUrl(url) {
  try {
    const urlObj = new URL(url);
    // Remove only problematic tracking parameters that can cause issues
    // Keep the URL structure intact for all Twitter/X formats
    const paramsToDelete = ["s", "t", "source", "ref", "ref_url", "cxt", "cn"];
    paramsToDelete.forEach((param) => {
      if (urlObj.searchParams.has(param)) {
        urlObj.searchParams.delete(param);
      }
    });
    const cleaned = urlObj.toString();
    console.log(`🧹 URL cleaned: ${url} → ${cleaned}`);
    return cleaned;
  } catch (error) {
    console.log("⚠️ URL cleaning failed, using original:", error.message);
    return url; // Return original if cleaning fails
  }
}

// ================== MAIN PROCESSING FUNCTION ==================
async function processProfile(
  profileDir,
  profileName,
  accountIndex,
  batchSlot,
  tweetUrl,
  actions,
  chatId,
) {
  // Check per-user cancellation before launching browser
  if (userCancellations[chatId] && userCancellations[chatId].cancelled) {
    console.log(`❌ User ${chatId} cancelled before launching ${profileName}`);
    return { name: profileName, success: false, reason: "Cancelled" };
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
    protocolTimeout: 120000, // Increase timeout to 2 minutes for slow browsers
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
    // Check per-user cancellation after browser launch
    if (userCancellations[chatId] && userCancellations[chatId].cancelled) {
      console.log(`❌ User ${chatId} cancelled after launching ${profileName}`);
      await browser.close();
      return { name: profileName, success: false, reason: "Cancelled" };
    }

    // CRITICAL FIX: Give Chrome time to fully launch and restore tabs
    console.log(`⏳ Waiting for Chrome to fully launch...`);
    await sleep(2000); // Wait 2 seconds for Chrome to stabilize

    // CRITICAL FIX: Check for X.com tabs with retry mechanism
    console.log(`🔍 Checking for restored X.com tabs...`);

    let xTab = null;
    let pages = [];
    let retries = 0;
    const maxRetries = 4; // Optimized to 4 retries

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
        await sleep(1000);
      }
    }

    // Use X tab if found, otherwise navigate blank tab to X.com
    let page;
    if (xTab) {
      console.log(`✅ Using restored X.com tab`);
      page = xTab;
    } else {
      console.log(`⚠️ No X.com tab found after ${maxRetries} retries`);
      console.log(`📝 Will navigate blank tab to X.com...`);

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
      } catch (newPageError) {
        console.log(`⚠️ Could not create new page: ${newPageError.message}`);
      }
    }

    // CRITICAL: Verify page is still valid before proceeding
    try {
      const currentUrl = page.url();
      console.log(`🔍 Current tab URL: ${currentUrl}`);

      // Check if we're on a blank page or chrome:// page
      if (currentUrl === "about:blank" || currentUrl.includes("chrome://")) {
        console.log(`⚠️ We're on a blank tab! Will navigate to X.com...`);
        // Don't try to switch, just navigate current tab to X.com
      } else if (
        currentUrl.includes("x.com") ||
        currentUrl.includes("twitter.com")
      ) {
        console.log(`✅ Already on X.com tab, good to go!`);
      } else {
        console.log(`⚠️ Unknown tab type, will navigate to X.com`);
      }
    } catch (urlError) {
      console.log(
        `⚠️ Could not get page URL: ${urlError.message}, page might be closed`,
      );
      // Try to create a new page if current one is closed
      try {
        page = await browser.newPage();
        console.log(`✅ Created new page after URL check failed`);
      } catch (newPageError) {
        console.log(`❌ Could not create new page: ${newPageError.message}`);
        throw new Error("Cannot get a valid page to work with");
      }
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
        console.log(`⚠️ No X tab found, will navigate current tab to X.com`);
      }
    } else if (
      currentUrl.includes("x.com") ||
      currentUrl.includes("twitter.com")
    ) {
      console.log(`✅ Already on X.com tab, good to go!`);
    } else {
      console.log(`⚠️ Unknown tab type, current URL: ${currentUrl}`);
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

    // Wait for loading spinners to disappear and page to be ready
    console.log(`⏳ ${profileName} waiting for page to fully load...`);
    await sleepWithJitter(SLEEP_MS, accountIndex); // Initial wait

    // Wait for common loading indicators to disappear
    try {
      // Wait for loading spinners to be gone (up to 10 seconds)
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

    // Additional wait for page to stabilize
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
      const errorMsg = `${profileName} is NOT logged in.`;
      console.log(`⚠️ ${errorMsg}`);
      console.log(
        `   The page may still be loading or the account is not authenticated.`,
      );
      console.log(
        `   Try running the account manually once to ensure it's logged in.`,
      );
      // Only send error message, don't spam Discord for every account
      return { name: profileName, success: false, reason: "Not logged in" };
    }

    console.log(`✅ ${profileName} is logged in — proceeding...`);

    // Configuration timer - allows manual setup (data saver, etc.) before redirecting to tweet
    if (ENABLE_CONFIG_TIMER) {
      console.log(
        `\n⏱️ Configuration Timer: ${CONFIG_TIMER_SECONDS} seconds...`,
      );
      console.log(`   👉 Enable data saver NOW in browser window!`);
      for (let i = CONFIG_TIMER_SECONDS; i > 0; i--) {
        console.log(`   ⏳ ${i} seconds remaining...`);
        await sleep(1000);
      }
      console.log(`   ✅ Timer complete - redirecting to tweet now!\n`);
    }

    try {
      await page.goto(tweetUrl, { waitUntil: "networkidle2", timeout: 60000 });
      await sleepWithJitter(2500, accountIndex); // Match teletwit.js exactly

      // Smart scrolling based on comprehensive tweet analysis
      const tweetAnalysis = await analyzeTweetSize(page);

      if (!tweetAnalysis) {
        await page.evaluate(() => window.scrollBy(0, 300));
      } else {
        // Smart scroll calculation based on comprehensive analysis
        let scrollAmount = 300; // Default

        if (tweetAnalysis.height < 150) {
          // Extremely small tweet (just text, no media)
          scrollAmount = 80;
        } else if (
          tweetAnalysis.height < 250 &&
          tweetAnalysis.textLength < 100
        ) {
          // Small text-only tweet
          scrollAmount = 120;
        } else if (tweetAnalysis.height < 350) {
          // Medium-small tweet
          scrollAmount = 180;
        } else if (
          tweetAnalysis.height < 500 &&
          tweetAnalysis.imageCount === 0 &&
          !tweetAnalysis.hasVideo
        ) {
          // Medium text tweet
          // (was 250 — overscrolled past the like/bookmark action bar)
          scrollAmount = 180;
        } else if (tweetAnalysis.imageCount > 0 || tweetAnalysis.hasVideo) {
          // Tweet with media
          scrollAmount = 400;
        } else if (tweetAnalysis.hasQuote) {
          // Tweet with quote
          scrollAmount = 450;
        } else if (tweetAnalysis.height < 700) {
          // Large tweet
          scrollAmount = 350;
        } else {
          // Very large tweet
          scrollAmount = 500;
        }

        // Apply the smart scroll
        await page.evaluate(
          (amount) => window.scrollBy(0, amount),
          scrollAmount,
        );
        await sleepWithJitter(1000, accountIndex); // Match teletwit.js exactly
      }

      // Wait for tweet actions to be fully loaded with enhanced retry logic
      let actionsVisible = false;
      for (let attempt = 1; attempt <= 4; attempt++) {
        try {
          await page.waitForSelector('[data-testid="retweet"]', {
            timeout: 3500,
          });
          actionsVisible = true;
          break;
        } catch (e) {
          if (attempt < 4) {
            // Smart adjustment based on attempt number
            const adjustment =
              attempt === 1
                ? 30
                : attempt === 2
                  ? 60
                  : attempt === 3
                    ? -40
                    : 20;
            await page.evaluate((amt) => window.scrollBy(0, amt), adjustment);
            await sleepWithJitter(700, accountIndex);
          }
        }
      }

      if (!actionsVisible) {
        // Final recovery attempt: scroll back and try again
        await page.evaluate(() => window.scrollBy(0, -80));
        await sleepWithJitter(600, accountIndex);

        // One last check
        try {
          await page.waitForSelector('[data-testid="retweet"]', {
            timeout: 2000,
          });
        } catch (e) {
          // Actions still not detected, will proceed with caution
        }
      }

      await sleepWithJitter(500, accountIndex);

      // Center the tweet's action bar (like/bookmark row) in the viewport.
      // Fixes medium tweets where the initial scroll pushes the bar off-screen.
      try {
        await page.evaluate(() => {
          const tweet = document.querySelector(
            '[role="article"], [data-testid="tweet"]',
          );
          if (!tweet) return;
          const likeBtn = tweet.querySelector(
            '[data-testid="like"], [data-testid="unlike"]',
          );
          if (!likeBtn) return;
          const rect = likeBtn.getBoundingClientRect();
          const vh = window.innerHeight;
          // Only nudge if the bar is off-screen or too close to an edge
          if (rect.top < 0 || rect.bottom > vh) {
            const target = vh / 2 - rect.height / 2; // vertical center
            window.scrollBy(0, rect.top - target);
          }
        });
        await sleepWithJitter(500, accountIndex);
      } catch (e) {
        // Centering is best-effort; clickIfVisible will recover if it fails
      }
    } catch (navError) {
      const errorMsg = `🔥 Navigation error for ${profileName}: ${navError.message}`;
      console.error(errorMsg);
      console.error(`   URL that failed: ${tweetUrl}`);
      await botSend(chatId, {
        content: `❌ ${errorMsg}\n\nURL: ${tweetUrl}`,
      });
      return { name: profileName, success: false, reason: "Navigation failed" };
    }

    const actionResults = {};

    // ↩️ Undo (unlike + unbookmark + unretweet)
    if (actions.includes("undo")) {
      console.log(`↩️ ${profileName} starting Undo flow...`);
      const undoneActions = [];

      // ❤️ Unlike
      const unliked = await clickIfVisible(page, [
        'div[data-testid="unlike"]',
        'button[data-testid="unlike"]',
      ]);
      if (unliked) {
        console.log(`💔 ${profileName} unliked the tweet.`);
        undoneActions.push("like");
      } else {
        console.log(`⏭️ ${profileName} had not liked this tweet.`);
      }
      await sleepWithJitter(1000, accountIndex);

      // 🔖 Unbookmark
      const unbookmarked = await clickIfVisible(page, [
        'div[data-testid="removeBookmark"]',
        'button[data-testid="removeBookmark"]',
      ]);
      if (unbookmarked) {
        console.log(`🗑️ ${profileName} removed the bookmark.`);
        undoneActions.push("bookmark");
      } else {
        console.log(`⏭️ ${profileName} had not bookmarked this tweet.`);
      }
      await sleepWithJitter(1000, accountIndex);

      // 🔁 Unretweet — click opens the menu, then confirm the first menu item
      let unretweetClicked = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        unretweetClicked = await clickIfVisible(page, [
          'div[data-testid="unretweet"]',
          'button[data-testid="unretweet"]',
        ]);
        if (unretweetClicked) break;
        await sleep(800);
      }
      if (unretweetClicked) {
        await sleepWithJitter(1000, accountIndex);
        const unretweetMenuItems = await page.$$(`div[role="menuitem"]`);
        if (unretweetMenuItems.length > 0) {
          await unretweetMenuItems[0].click();
          console.log(`🔁 ${profileName} unretweeted the tweet.`);
          undoneActions.push("retweet");
        } else {
          console.log(`⚠️ Unretweet menu not found — pressing Escape.`);
          await page.keyboard.press("Escape").catch(() => {});
        }
      } else {
        console.log(`⏭️ ${profileName} had not retweeted this tweet.`);
      }
      await sleepWithJitter(1000, accountIndex);

      actionResults.undo =
        undoneActions.length > 0
          ? `undone (${undoneActions.join(", ")})`
          : "nothing to undo";
      console.log(`↩️ ${profileName} undo result: ${actionResults.undo}`);
    }

    // ❤️ Like
    if (actions.includes("like")) {
      const alreadyLiked = await isAlreadyLiked(page);
      if (alreadyLiked) {
        console.log(`⏭️ ${profileName} already liked this tweet — skipping.`);
        actionResults.like = "already liked";
      } else {
        // Enhanced click logic with multiple attempts and scroll adjustments
        let liked = false;
        for (let attempt = 1; attempt <= 4; attempt++) {
          // Try clicking with various selectors
          liked = await clickIfVisible(page, [
            'div[data-testid="like"]',
            'button[data-testid="like"]',
            'svg[aria-label="Like"]',
          ]);

          if (liked) break;

          // If not successful, try adjusting scroll position
          if (attempt < 4) {
            const scrollAdjustment =
              attempt === 1 ? 0 : attempt === 2 ? 50 : attempt === 3 ? -30 : 20;
            await page.evaluate(
              (amt) => window.scrollBy(0, amt),
              scrollAdjustment,
            );
            await sleepWithJitter(600, accountIndex);
          }
        }

        if (liked) {
          console.log(`❤️ ${profileName} liked the tweet.`);
          actionResults.like = "success";
        } else {
          console.log(`⚠️ ${profileName} could not like tweet after retries.`);
          actionResults.like = "failed";
        }
      }
      await sleepWithJitter(1000, accountIndex); // Match teletwit.js exactly
    }

    // 🔖 Bookmark
    if (actions.includes("bookmark")) {
      const alreadyBookmarked = await isAlreadyBookmarked(page);
      if (alreadyBookmarked) {
        console.log(
          `⏭️ ${profileName} already bookmarked this tweet — skipping.`,
        );
        actionResults.bookmark = "already bookmarked";
      } else {
        const bookmarked = await clickIfVisible(page, [
          'div[data-testid="bookmark"]',
          'button[data-testid="bookmark"]',
          'svg[aria-label="Bookmark"]',
        ]);
        if (bookmarked) {
          console.log(`🔖 ${profileName} bookmarked the tweet.`);
          actionResults.bookmark = "success";
        } else {
          actionResults.bookmark = "failed";
        }
      }
      await sleepWithJitter(1000, accountIndex); // Match teletwit.js exactly
    }

    // 🗒️ Community Note rating
    if (actions.includes("note")) {
      console.log(`🗒️ ${profileName} starting Community Note rating flow...`);
      const noteResult = await rateCommunityNote(
        page,
        profileName,
        accountIndex,
      );
      actionResults.note = noteResult;
      if (noteResult === "rated") {
        console.log(`🗒️ ${profileName} rated the community note.`);
      } else if (noteResult === "failed") {
        console.log(`⚠️ ${profileName} community note rating failed.`);
      }
      await sleepWithJitter(1000, accountIndex);
    }

    // ✍️ Quote Tweet
    if (actions.includes("quote")) {
      console.log(`📝 ${profileName} starting Quote flow...`);

      let retweetClicked = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        console.log(`🔄 Retweet icon click attempt ${attempt}/3...`);
        retweetClicked = await clickIfVisible(page, [
          'div[data-testid="retweet"]',
          'button[data-testid="retweet"]',
          'div[data-testid="unretweet"]',
          'button[data-testid="unretweet"]',
        ]);
        if (retweetClicked) {
          console.log(
            `✅ Retweet icon clicked successfully on attempt ${attempt}`,
          );
          break;
        }
        if (attempt < 3) {
          console.log(`⏳ Waiting 1 second before retry...`); // Match teletwit.js
          await sleep(1000); // Fixed sleep, not jitter (match teletwit.js)
        }
      }

      if (!retweetClicked) {
        console.log(
          `⚠️ ${profileName} could not find retweet icon for quote after 3 attempts.`,
        );
        return { name: profileName, success: false, reason: "No retweet icon" }; // Match teletwit.js early return
      } else {
        // ✅ FIX: wait for the retweet menu to actually open, then click the
        // real Quote item — an <a href="/compose/post" role="menuitem"> with
        // text "Quote". Never click by position and never fall back to the
        // sidebar Post link (a[href="/compose/post"] without role="menuitem").
        let quoteClicked = false;
        for (let attempt = 1; attempt <= 3 && !quoteClicked; attempt++) {
          try {
            await page.waitForSelector('[role="menu"] [role="menuitem"]', {
              timeout: 5000,
            });
          } catch (e) {
            // Menu didn't open — re-click the retweet icon and retry
            console.log(
              `⏳ Retweet menu not open, re-clicking icon (attempt ${attempt}/3)...`,
            );
            await clickIfVisible(page, [
              'div[data-testid="retweet"]',
              'button[data-testid="retweet"]',
              'div[data-testid="unretweet"]',
              'button[data-testid="unretweet"]',
            ]);
            await sleep(1000);
            continue;
          }

          quoteClicked = await page.evaluate(() => {
            const items = document.querySelectorAll(
              '[role="menu"] [role="menuitem"]',
            );
            for (const el of items) {
              const isQuoteLink =
                el.tagName === "A" &&
                (el.getAttribute("href") || "").startsWith("/compose/post");
              const txt = (el.innerText || "").trim().toLowerCase();
              if (isQuoteLink || txt === "quote") {
                el.click();
                return true;
              }
            }
            return false;
          });

          if (!quoteClicked) await sleep(1000);
        }

        if (!quoteClicked) {
          console.log(`⚠️ Quote menu item not found for ${profileName}.`);
          await page.keyboard.press("Escape").catch(() => {});
          return {
            name: profileName,
            success: false,
            reason: "No quote menu",
          }; // Match teletwit.js early return
        }

        // ✅ FIX: wait until the quote compose dialog actually opens — the
        // URL must become /compose/post — BEFORE typing anything. Otherwise
        // the tweet page's "Post your reply" textbox matches the same
        // selectors and the quote would be typed/posted as a reply comment.
        let dialogOpen = false;
        try {
          await page.waitForFunction(
            () => window.location.pathname.startsWith("/compose/post"),
            { timeout: 15000 },
          );
          dialogOpen = true;
        } catch (e) {
          dialogOpen = false;
        }

        if (!dialogOpen) {
          console.log(
            `⚠️ ${profileName}: quote dialog did not open (URL never became /compose/post) — skipping quote instead of typing into the reply box.`,
          );
          await page.keyboard.press("Escape").catch(() => {});
          return {
            name: profileName,
            success: false,
            reason: "Quote dialog did not open",
          };
        }
        console.log(`✅ ${profileName}: quote compose dialog is open.`);

        await page
          .waitForSelector('div[role="textbox"]', { timeout: 10000 })
          .catch(() => {});

        await sleepWithJitter(800, accountIndex); // Match teletwit.js exactly
        await page.click('div[role="textbox"]');
        await sleepWithJitter(400, accountIndex); // Match teletwit.js exactly

        const randomQuote = getNextQuote();
        await page.type('div[role="textbox"]', randomQuote, { delay: 60 }); // Match teletwit.js exactly
        console.log(`💬 ${profileName} typed quote: "${randomQuote}"`);
        await sleepWithJitter(1000, accountIndex); // Match teletwit.js exactly

        // ✅ FIX: click the compose Post button (data-testid="tweetButton")
        // only after the quote has been written; retry while it's disabled
        let posted = false;
        for (let attempt = 1; attempt <= 3 && !posted; attempt++) {
          try {
            await page.waitForSelector('button[data-testid="tweetButton"]', {
              timeout: 5000,
            });
            posted = await page.evaluate(() => {
              const btn = document.querySelector(
                'button[data-testid="tweetButton"]',
              );
              if (!btn) return false;
              if (
                btn.disabled ||
                btn.getAttribute("aria-disabled") === "true" ||
                (btn.getAttribute("class") || "").includes("r-disabled")
              ) {
                return false;
              }
              btn.click();
              return true;
            });
          } catch (e) {
            posted = false;
          }
          if (!posted) await sleep(1000);
        }

        if (posted) {
          console.log(`✅ ${profileName} posted Quote successfully!`);
          actionResults.quote = "success";
        } else {
          console.log(
            `⚠️ ${profileName} could not post Quote (may already be quoted). Continuing...`,
          );
          actionResults.quote = "failed";
        }

        await sleepWithJitter(2500, accountIndex); // Match teletwit.js exactly
      }
    }

    // 🔁 Retweet
    if (actions.includes("retweet")) {
      const alreadyRetweeted = await isAlreadyRetweeted(page);
      if (alreadyRetweeted) {
        console.log(
          `⏭️ ${profileName} already retweeted this tweet — skipping.`,
        );
        actionResults.retweet = "already retweeted";
      } else {
        console.log(`🔁 ${profileName} performing simple retweet now...`);

        let rtButton = false;
        for (let attempt = 1; attempt <= 3; attempt++) {
          console.log(
            `🔄 Retweet icon click attempt ${attempt}/3 for repost...`,
          );
          rtButton = await clickIfVisible(page, [
            'div[data-testid="retweet"]',
            'button[data-testid="retweet"]',
          ]);
          if (rtButton) {
            console.log(
              `✅ Retweet icon clicked successfully on attempt ${attempt}`,
            );
            break;
          }
          if (attempt < 3) {
            console.log(`⏳ Waiting 1 second before retry...`); // Match teletwit.js
            await sleep(1000); // Fixed sleep, not jitter (match teletwit.js)
          }
        }

        if (!rtButton) {
          console.log(
            `⚠️ ${profileName} could not find Retweet icon for repost after 3 attempts.`,
          );
          return {
            name: profileName,
            success: false,
            reason: "No repost icon",
          }; // Match teletwit.js early return
        } else {
          await sleepWithJitter(1000, accountIndex); // Match teletwit.js exactly

          const repostMenuItems = await page.$$(`div[role="menuitem"]`);
          if (repostMenuItems.length > 0) {
            await repostMenuItems[0].click();
            console.log(`🔁 ${profileName} clicked "Retweet" successfully.`);
            actionResults.retweet = "success";
          } else {
            console.log(`⚠️ Retweet menu not found for repost.`);
            return {
              name: profileName,
              success: false,
              reason: "Repost menu missing",
            }; // Match teletwit.js early return
          }

          await sleepWithJitter(1500, accountIndex); // Match teletwit.js exactly
          console.log(`✅ ${profileName} completed Quote + Repost sequence.`);
        }
      }
    }

    // Check per-user cancellation before sending any messages
    if (userCancellations[chatId] && userCancellations[chatId].cancelled) {
      console.log(
        `❌ User ${chatId} cancelled before sending messages for ${profileName}`,
      );
      return { name: profileName, success: false, reason: "Cancelled" };
    }

    // Skip individual failure messages - final summary will show everything
    // No need to spam user with individual account updates during processing

    return { name: profileName, success: true, actions: actionResults };
  } catch (err) {
    // Handle all types of errors including timeouts
    let errorMsg = `🔥 Error with ${profileName}: ${err.message}`;

    // Special handling for timeout errors
    if (err.message && err.message.includes("timed out")) {
      errorMsg = `⏱️ Timeout with ${profileName}: Browser took too long to respond`;
      console.error(errorMsg);
      console.error(
        `   This usually happens when the browser is unresponsive or the page is very slow.`,
      );
      console.error(`   Continuing to next account...`);
      // Don't spam user with timeout messages - just log it
      return {
        name: profileName,
        success: false,
        reason: "Browser timeout - continuing to next account",
      };
    }

    console.error(errorMsg);
    // Only send message for non-timeout errors to avoid spam
    if (!err.message || !err.message.includes("timed out")) {
      try {
        await botSend(chatId, { content: `❌ ${errorMsg}` });
      } catch (sendError) {
        console.error("Could not send error message:", sendError.message);
      }
    }
    return { name: profileName, success: false, reason: err.message };
  } finally {
    try {
      await browser.close();
    } catch (closeError) {
      console.error(
        `Error closing browser for ${profileName}:`,
        closeError.message,
      );
    }
  }
}

// ================== JOB PROCESSING ==================
async function processJob(tweetUrl, actions, chatId) {
  const isCurrentlyProcessing =
    isQueueProcessing || processingState.isProcessing;

  if (isCurrentlyProcessing) {
    // Something is already running - queue this job
    jobQueue.push({
      tweetUrl,
      actions,
      chatId,
      timestamp: new Date(),
    });

    console.log(`📝 Job queued. Queue length: ${jobQueue.length}`);

    await botSend(chatId, {
      content: `📝 JOB QUEUED\n\nYour job will be processed after the current one completes.\nPosition in queue: ${jobQueue.length}\n\n⏳ Please wait...`,
    });
  } else {
    // Nothing is running - start immediately without queue
    console.log(`🚀 Starting job immediately (no queue)`);

    // Add to queue so processQueue can pick it up
    jobQueue.push({
      tweetUrl,
      actions,
      chatId,
      timestamp: new Date(),
    });

    // Start processing immediately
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
    processingState.currentJob = { url: job.tweetUrl, actions: job.actions };
    processingState.currentChatId = job.chatId; // Track whose job this is
    processingState.results = [];
    processingState.startTime = new Date();

    try {
      const actionIcons = {
        like: "❤️",
        bookmark: "🔖",
        quote: "✍️",
        retweet: "🔁",
        note: "🗒️",
        undo: "↩️",
      };

      const actionDisplay = job.actions.map((a) => actionIcons[a]).join(" ");

      await botSend(job.chatId, {
        content: `🚀 STARTING PROCESSING\n\n📱 URL: ${job.tweetUrl}\n🎯 Actions: ${actionDisplay}\n👥 Accounts: ${ACCOUNT_NAMES.length}\n\n⏱️ Started at: ${processingState.startTime.toLocaleString()}`,
      });

      // Process accounts in parallel batches
      const CONCURRENCY = 2;
      for (let i = 0; i < ACCOUNT_NAMES.length; i += CONCURRENCY) {
        // Check if job was cancelled mid-processing
        if (job.chatId && processingState.currentChatId !== job.chatId) {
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
              job.tweetUrl,
              job.actions,
              job.chatId,
            );
          }),
        );

        processingState.results.push(...batchResults);

        // Check if job was cancelled during batch processing
        if (
          !processingState.isProcessing ||
          processingState.currentChatId !== job.chatId
        ) {
          console.log(
            `❌ Job was cancelled for user ${job.chatId} during batch processing`,
          );
          // Send cancellation message with START button
          try {
            await botSend(job.chatId, {
              content: "✅ Job cancelled.",
              components: startNewRow(),
            });
          } catch (error) {
            console.error(
              "Could not send cancellation message:",
              error.message,
            );
          }
          break; // Exit the loop silently
        }

        // Only send batch update if there are issues (reduce Discord spam)
        const hasFailures = batchResults.some((r) => !r.success);
        if (hasFailures) {
          const batchSummary = batchResults
            .map((r) => (r.success ? `✅${r.name}` : `❌${r.name}`))
            .join(", ");
          await botSend(job.chatId, {
            content: `📦 Batch complete: ${batchSummary}`,
          });
        }
      }

      // Only generate final summary if job wasn't cancelled
      if (
        !processingState.isProcessing ||
        processingState.currentChatId !== job.chatId
      ) {
        console.log(
          `⏭️ Job was cancelled, skipping final summary for user ${job.chatId}`,
        );
        // Send cancellation message with START button
        try {
          await botSend(job.chatId, {
            content: "✅ Job cancelled.",
            components: startNewRow(),
          });
        } catch (error) {
          console.error("Could not send cancellation message:", error.message);
        }
        continue; // Skip to next job in queue
      }

      // Generate final summary
      const successCount = processingState.results.filter(
        (r) => r.success,
      ).length;
      const failureCount = processingState.results.filter(
        (r) => !r.success,
      ).length;
      const endTime = new Date();
      const duration = Math.round((endTime - processingState.startTime) / 1000);

      let summaryMessage = `✅ **PROCESSING COMPLETE**\n\n`;
      summaryMessage += `📊 Results: ${successCount}/${ACCOUNT_NAMES.length} succeeded\n`;
      summaryMessage += `⏱️ Duration: ${duration} seconds\n\n`;

      if (failureCount > 0) {
        summaryMessage += `❌ Failed accounts:\n`;
        processingState.results
          .filter((r) => !r.success)
          .forEach((r) => {
            summaryMessage += `  • ${r.name}: ${r.reason}\n`;
          });
        summaryMessage += `\n`;
      }

      summaryMessage += `✅ Successful accounts:\n`;
      processingState.results
        .filter((r) => r.success)
        .forEach((r) => {
          const actionStatus = Object.entries(r.actions || {})
            .map(([action, result]) => {
              const icons = {
                like: "❤️",
                bookmark: "🔖",
                quote: "✍️",
                retweet: "🔁",
                note: "🗒️",
                undo: "↩️",
              };

              // ANY result that contains "already" is SUCCESS (not failure)
              if (!result) {
                return `${icons[action]}⊘`; // No result = failure
              }

              const resultStr = String(result).toLowerCase().trim();

              // Success states that show ✓
              const successStates = [
                "success",
                "already liked",
                "already bookmarked",
                "already retweeted",
                "liked",
                "bookmarked",
                "retweeted",
                "rated",
                "no note",
                "undone",
                "nothing to undo",
                "posted",
                "complete",
                "done",
              ];

              // If it contains "already" it's automatically success
              if (resultStr.includes("already")) {
                return `${icons[action]}✓`;
              }

              // Check against known success states
              if (
                successStates.some(
                  (state) => resultStr === state || resultStr.includes(state),
                )
              ) {
                return `${icons[action]}✓`;
              }

              // Everything else is failure
              return `${icons[action]}⊘`;
            })
            .join(" ");
          summaryMessage += `  • ${r.name}: ${actionStatus}\n`;
        });

      await botSend(job.chatId, {
        content: summaryMessage,
        components: startNewRow(),
      });
    } catch (error) {
      await botSend(job.chatId, {
        content: `🔥 CRITICAL ERROR: ${error.message}`,
      });
    } finally {
      processingState.isProcessing = false;
      processingState.currentJob = null;
      processingState.currentChatId = null; // Clear current user

      // Clear cancellation flag for this user so they can start new jobs
      if (userCancellations[job.chatId]) {
        delete userCancellations[job.chatId];
      }

      console.log(
        `✅ Job completed for user ${job.chatId}. Remaining jobs: ${jobQueue.length}`,
      );
    }
  }

  // Mark queue processing as complete
  isQueueProcessing = false;
  console.log(`🏁 Queue processing complete.`);

  // If new jobs were added while processing, start again
  if (jobQueue.length > 0) {
    console.log(`🔄 New jobs detected, restarting queue processing...`);
    setTimeout(() => processQueue(), 1000);
  }
}

// ================== COMMAND HANDLERS ==================
// Discord uses a "!" prefix — the "/" prefix is reserved for native
// slash commands (a separate feature we're not using here).
const COMMAND_PREFIX = "!";

function startTweetConversation(userId, reply) {
  // Clear any old cancellation flags for this user
  if (userCancellations[userId]) {
    delete userCancellations[userId];
  }

  // Only block if THIS specific user already has an active state
  if (userStates[userId]) {
    reply("⚠️ You already have an active operation. Send !cancel to stop it.");
    return;
  }

  // Start conversation - ask for URL
  userStates[userId] = { step: "waiting_url" };

  reply(
    `📱 Step 1/2: Send Tweet URL\n\nPlease paste the Twitter/X tweet URL you want to process.\n\nExample: https://x.com/elonmusk/status/123456\n\nSend !cancel to stop.`,
  );
}

function cancelEverything(userId) {
  // Set per-user cancellation flag
  userCancellations[userId] = {
    cancelled: true,
    cancelledAt: new Date(),
  };

  // Cancel everything for this user - no questions, no details
  delete userStates[userId];
  delete userSelections[userId];

  // Cancel jobs in queue for this user
  jobQueue = jobQueue.filter((job) => job.chatId !== userId);

  // Cancel current processing if it's this user's job
  if (
    processingState.isProcessing &&
    processingState.currentChatId === userId
  ) {
    processingState.isProcessing = false;
    processingState.currentJob = null;
    processingState.currentChatId = null;
  }
}

// ================== MESSAGE HANDLER (Commands + Interactive Flow) ==================
client.on(Events.MessageCreate, async (msg) => {
  try {
    // Ignore other bots and ourselves
    if (msg.author.bot) return;

    const userId = msg.author.id;
    const text = msg.content;
    const channel = msg.channel;

    // Remember where this user talks so progress messages go back there
    userChannels[userId] = channel.id;

    console.log(`📩 Message received from ${userId}: ${text}`);

    // Authorization check — unknown users get their ID printed so the
    // owner can paste it into AUTHORIZED_USER_IDS
    if (!AUTHORIZED_USER_IDS.includes(userId)) {
      console.log(`❌ Unauthorized Discord user: ${userId}`);
      console.log(`👉 Add this ID to AUTHORIZED_USER_IDS in disctwit.js: ${userId}`);
      await channel.send(
        `❌ You are not authorized to use this bot.\nYour Discord ID: \`${userId}\``,
      );
      return;
    }

    // ---------- Commands ----------
    if (text && text.startsWith(COMMAND_PREFIX)) {
      const command = text.slice(COMMAND_PREFIX.length).trim().split(/\s+/)[0].toLowerCase();

      // DiscSix controller owns "!ts ..." commands — ignore them completely
      // so the two bots never react to each other's messages
      if (command === "ts") return;

      if (command === "start" || command === "help") {
        await channel.send(
          `🤖 Twitter Automation Bot\n\nCommands:\n!tweet - Process a tweet (asks for URL step by step)\n!tweet <link> - Process a tweet directly, e.g. !tweet https://x.com/user/status/123\n!status - Show current status\n!cancel - Cancel current operation\n!help - Show this help message\n\nNormal messages are ignored — start with !tweet.\n\nBot is ready and waiting for commands...`,
        );
        return;
      }

      if (command === "tweet") {
        // Support "!tweet <link>" — jump straight to the action menu
        const argText = text
          .slice(COMMAND_PREFIX.length)
          .trim()
          .split(/\s+/)
          .slice(1)
          .join(" ")
          .trim();

        if (argText) {
          // Clear any old cancellation flags for this user
          if (userCancellations[userId]) {
            delete userCancellations[userId];
          }

          // Only block if THIS specific user already has an active state
          if (userStates[userId]) {
            await channel.send(
              "⚠️ You already have an active operation. Send !cancel to stop it.",
            );
            return;
          }

          const cleanedUrl = cleanTwitterUrl(argText);
          userStates[userId] = { step: "waiting_actions", url: cleanedUrl };
          userSelections[userId] = [];

          console.log(`🚀 Direct !tweet <link> from user ${userId}: ${cleanedUrl}`);
          await channel.send(actionMenuPayload(cleanedUrl, userSelections[userId]));
          return;
        }

        startTweetConversation(userId, (m) => channel.send(m));
        return;
      }

      if (command === "cancel") {
        cancelEverything(userId);
        await channel.send("✅ Cancelled.");
        return;
      }

      if (command === "status") {
        let statusMessage = `📊 Bot Status\n\n`;

        if (processingState.isProcessing) {
          statusMessage += `Status: 🔄 Processing\n`;
          statusMessage += `URL: ${processingState.currentJob.url}\n`;
          statusMessage += `Actions: ${processingState.currentJob.actions.join(", ")}\n`;
          statusMessage += `Progress: ${processingState.results.length}/${ACCOUNT_NAMES.length} accounts\n`;

          if (processingState.results.length > 0) {
            statusMessage += `\nRecent results:\n`;
            processingState.results.slice(-5).forEach((r) => {
              statusMessage += `  ${r.success ? "✅" : "❌"} ${r.name}\n`;
            });
          }
        } else {
          statusMessage += `Status: ✅ Idle\n`;
          statusMessage += `Accounts: ${ACCOUNT_NAMES.length}\n`;
          statusMessage += `Last run: ${processingState.startTime ? processingState.startTime.toLocaleString() : "Never"}\n`;

          if (processingState.results.length > 0) {
            const successCount = processingState.results.filter(
              (r) => r.success,
            ).length;
            statusMessage += `\nLast run results: ${successCount}/${processingState.results.length} succeeded`;
          }
        }

        await channel.send(statusMessage);
        return;
      }

      // Unknown command
      await channel.send(
        `❓ Unknown command. Send !help for all commands.`,
      );
      return;
    }

    // ---------- Interactive flow (plain text messages) ----------
    if (!text) return;

    // Check if user is in a conversation state.
    // Normal chat ("hi", "hello") is IGNORED — a tweet job only starts
    // with an explicit !tweet or !tweet <link> command.
    if (!userStates[userId]) {
      console.log(`💬 Normal chat from user ${userId}, ignoring: ${text}`);
      return;
    }

    const state = userStates[userId];
    console.log(`👤 User ${userId} state: ${state.step}`);

    if (state.step === "waiting_url") {
      console.log(`🔍 Validating URL: ${text}`);

      // Validate URL
      if (!isValidTwitterUrl(text)) {
        console.log(`❌ Invalid URL: ${text}`);
        await channel.send(
          "❌ Invalid Twitter URL.\n\n" +
            "Please send a valid tweet URL.\n\n" +
            "Example: https://x.com/elonmusk/status/123456\n\n" +
            "Send !cancel to stop.",
        );
        return;
      }

      console.log(`✅ URL valid: ${text}`);

      // Clean the URL to remove unnecessary query parameters (keeps all URL formats working)
      const cleanedUrl = cleanTwitterUrl(text);
      console.log(`✅ Using URL: ${cleanedUrl}`);

      // URL is valid, move to action selection
      state.url = cleanedUrl;
      state.step = "waiting_actions";

      // Initialize empty selection for this user
      userSelections[userId] = [];

      console.log(`🎯 Showing action menu to user ${userId}`);

      try {
        await channel.send(actionMenuPayload(cleanedUrl, userSelections[userId]));
        console.log(`✅ Action menu sent successfully`);
      } catch (error) {
        console.error(`❌ Error sending action menu: ${error.message}`);
        await channel.send(`❌ Error: ${error.message}`);
      }
    }
  } catch (error) {
    console.error("❌ Error in message handler:", error.message);
  }
});

// ================== BUTTON HANDLER (replaces Telegram callback_query) ==================
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isButton()) return;

  const userId = interaction.user.id;
  const data = interaction.customId;
  const channel = interaction.channel;

  // Remember where this user talks
  userChannels[userId] = interaction.channelId;

  console.log(`🔘 Button clicked: ${data} by user ${userId}`);

  try {
    // Check authorization
    if (!AUTHORIZED_USER_IDS.includes(userId)) {
      await interaction.reply({
        content: "❌ Not authorized",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    // Handle cancellation first (doesn't require active state)
    if (data === "action_cancel") {
      cancelEverything(userId);

      await interaction.update({
        content: "✅ Cancelled.",
        components: startNewRow(),
      });
      return;
    }

    // Handle start new job (can be called from completion screen or anytime)
    if (data === "start_new") {
      // Clear any old cancellation flags for this user
      if (userCancellations[userId]) {
        delete userCancellations[userId];
      }

      // Only block if THIS specific user already has an active state
      if (userStates[userId]) {
        await interaction.reply({
          content: "⚠️ You already have an active operation. Send !cancel to stop it.",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      // Start conversation - ask for URL
      userStates[userId] = { step: "waiting_url" };

      await interaction.reply({
        content: `📱 Step 1/2: Send Tweet URL\n\nPlease paste the Twitter/X tweet URL you want to process.\n\nExample: https://x.com/elonmusk/status/123456\n\nSend !cancel to stop.`,
      });
      return;
    }

    // Check if user is in action selection state
    if (!userStates[userId] || userStates[userId].step !== "waiting_actions") {
      await interaction.reply({
        content: "❌ Invalid operation - please start over with !tweet",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const state = userStates[userId];

    // Initialize selection array if needed
    if (!userSelections[userId]) {
      userSelections[userId] = [];
    }

    // Handle toggle actions
    if (data.startsWith("toggle_")) {
      const action = data.replace("toggle_", "");
      // Note and Undo are exclusive — they can never be combined with
      // anything else (including each other)
      const EXCLUSIVE_ACTIONS = ["note", "undo"];

      // Toggle the action
      const actionIndex = userSelections[userId].indexOf(action);
      if (actionIndex > -1) {
        // Remove action (deselect)
        userSelections[userId].splice(actionIndex, 1);
        console.log(`❌ Deselected: ${action}`);
      } else if (EXCLUSIVE_ACTIONS.includes(action)) {
        // Selecting an exclusive action clears everything else
        const cleared = userSelections[userId].length;
        userSelections[userId] = [action];
        console.log(
          `✅ Selected exclusive: ${action} — cleared ${cleared} other selection(s)`,
        );
      } else {
        // Regular actions can't be combined with note/undo — drop them
        userSelections[userId] = userSelections[userId].filter(
          (a) => !EXCLUSIVE_ACTIONS.includes(a),
        );
        userSelections[userId].push(action);
        console.log(`✅ Selected: ${action}`);
      }
    }
    // Handle preset selection buttons - SMART selection logic
    else if (data === "select_like_bookmark") {
      // Presets use regular actions only — drop exclusive note/undo
      userSelections[userId] = userSelections[userId].filter(
        (a) => a !== "note" && a !== "undo",
      );
      if (!userSelections[userId].includes("like")) {
        userSelections[userId].push("like");
      }
      if (!userSelections[userId].includes("bookmark")) {
        userSelections[userId].push("bookmark");
      }
      console.log(`✅ Selected preset: like + bookmark`);
    } else if (data === "select_quote_retweet") {
      // Presets use regular actions only — drop exclusive note/undo
      userSelections[userId] = userSelections[userId].filter(
        (a) => a !== "note" && a !== "undo",
      );
      if (!userSelections[userId].includes("quote")) {
        userSelections[userId].push("quote");
      }
      if (!userSelections[userId].includes("retweet")) {
        userSelections[userId].push("retweet");
      }
      console.log(`✅ Selected preset: quote + retweet`);
    } else if (data === "select_all") {
      // Add all missing actions (smart - no duplicates)
      // ALL uses regular actions only — never note/undo, and drops them if selected
      userSelections[userId] = userSelections[userId].filter(
        (a) => a !== "note" && a !== "undo",
      );
      // Note is intentionally NOT part of ALL — it's opt-in only (used when needed)
      ["like", "bookmark", "quote", "retweet"].forEach((action) => {
        if (!userSelections[userId].includes(action)) {
          userSelections[userId].push(action);
        }
      });
      console.log(`✅ Selected all actions`);
    } else if (data === "clear_all") {
      userSelections[userId] = [];
      console.log(`🧹 Cleared all selections`);
    }
    // Handle start processing
    else if (data === "start_processing") {
      const selectedActions = userSelections[userId] || [];

      if (selectedActions.length === 0) {
        await interaction.reply({
          content: "❌ Please select at least one action",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      // Check if state has URL (safety check)
      if (!state || !state.url) {
        await interaction.reply({
          content: "❌ URL not found - please start over",
          flags: MessageFlags.Ephemeral,
        });
        delete userStates[userId];
        delete userSelections[userId];
        return;
      }

      // Clear user state and start processing
      delete userStates[userId];
      delete userSelections[userId];

      const actionDisplay = selectedActions.join(", ");

      // Check if this will be queued or processed immediately
      const willBeQueued = isQueueProcessing;

      const messageText = willBeQueued
        ? `📝 JOB QUEUED!\n\n📱 URL: ${state.url}\n🎯 Actions: ${actionDisplay}\n\n⏳ Your job is queued and will start shortly...`
        : `🚀 JOB STARTING!\n\n📱 URL: ${state.url}\n🎯 Actions: ${actionDisplay}\n\n⏳ Your job is starting now...`;

      // Edit the menu message into a "job starting" confirmation
      await interaction.update({ content: messageText, components: [] });

      // Start processing
      await processJob(state.url, selectedActions, userId);
      return;
    } else {
      // Unknown button
      await interaction.reply({
        content: "❌ Unknown action",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    // Re-render the menu message with the updated selection state
    // (replaces Telegram's editMessageText + answerCallbackQuery combo)
    await interaction.update(actionMenuPayload(state.url, userSelections[userId]));
  } catch (error) {
    console.error(`❌ Button handler error: ${error.message}`);
    try {
      if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
        await interaction.reply({
          content: "❌ Error occurred",
          flags: MessageFlags.Ephemeral,
        });
      }
    } catch (replyError) {
      console.log("Could not reply to interaction:", replyError.message);
    }
  }
});

// ================== ERROR HANDLING ==================
// Replaces Telegram's polling_error — the Discord gateway reports errors here
client.on("error", (error) => {
  console.log(`[Discord Client Error]: ${error.message}`);
});

client.on("warn", (message) => {
  console.log(`[Discord Client Warning]: ${message}`);
});

client.on("shardDisconnect", (event, shardId) => {
  console.log(`[Discord] Shard ${shardId} disconnected — discord.js will auto-reconnect`);
});

// ================== STARTUP ==================
client.once(Events.ClientReady, (readyClient) => {
  console.log(`🤖 Discord Twitter Bot Started as ${readyClient.user.tag}`);
  console.log("📡 Waiting for commands...");
  console.log("👤 Authorized User IDs:", AUTHORIZED_USER_IDS.join(", ") || "(none yet — send a message in Discord to get yours)");
  console.log("👥 Available Accounts:", ACCOUNT_NAMES.length);
  console.log("🎯 Interactive Mode: Button-based selection");
  console.log("\n✨ Bot is ready! Send !start in your Discord server to begin");
});

client.login(DISCORD_BOT_TOKEN);

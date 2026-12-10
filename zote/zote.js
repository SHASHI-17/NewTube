import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";
import fs from "fs";
import path from "path";
import TelegramBot from "node-telegram-bot-api";
import { spawn, exec } from "child_process";
import https from "https";

// 🧩 Enable stealth plugin to bypass bot detection
puppeteer.use(StealthPlugin());

// ================== CONFIG ==================
const BASE_USER_DATA_DIR =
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
const SLEEP_MS = 1500; // Match twit.js exactly
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

// ================== CONFIGURATION TIMER ==================
// Set to true to enable timer before redirecting to tweet URL (allows manual data saver setup)
// Set to false to skip timer and redirect immediately
const ENABLE_CONFIG_TIMER = false;
const CONFIG_TIMER_SECONDS = 15; // How long to wait before redirecting to tweet URL (in seconds)

// Telegram Configuration
const TELEGRAM_BOT_TOKEN = "8915264413:AAELOPCBot0RzPQlGupo0ZtaZ8eufOrvc0E";
const AUTHORIZED_CHAT_IDS = ["1991164194", "6961012476"];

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

// ================== 💘 ROMANTIC KISS GIFS FOR MY PRINCESS ZOTE 💘 ==================
// Verified direct GIF URLs (hearts & kisses) that Telegram can fetch by URL
// 💖 The special one — always the FINAL kiss of every run, never shuffled
const FINAL_LOVE_GIF =
  "https://media1.tenor.com/m/0PPpG_KDQ60AAAAd/couple-cuddle-cuddle.gif";

const LOVE_GIFS = [
  // 💘 Love & kisses
  "https://media1.tenor.com/m/YibSppsGiFYAAAAC/love.gif",
  "https://media1.tenor.com/m/RFmhzeK8E9oAAAAC/bubu-dudu.gif",
  "https://media1.tenor.com/m/wATB92--wOgAAAAC/love-you.gif",
  "https://media1.tenor.com/m/A9noy1H6Pq4AAAAC/morning-kiss-couple-morning-kiss.gif",
  "https://media1.tenor.com/m/zBWaZBGDShMAAAAC/anime-hug.gif",
  // 💞 Hugs, cuddles & kisses collection
  "https://media1.tenor.com/m/VEIi07r3VdsAAAAC/kiss-love.gif",
  "https://media1.tenor.com/m/ZF1rl7qFDrcAAAAd/vanilla-sky-kissing-him.gif",
  "https://media1.tenor.com/m/SFVft441040AAAAC/couple-couple-cuddle.gif",
  "https://media1.tenor.com/m/xC2PUUvVklAAAAAC/bed-hug.gif",
  "https://media1.tenor.com/m/Q4CCRIeWUxEAAAAC/spavanje-zagrljaj.gif",
  "https://media1.tenor.com/m/8c5OdoppDL8AAAAC/couch-hug.gif",
  "https://media1.tenor.com/m/8Jus2wlnuXcAAAAC/pat-strawberries.gif",
  "https://media1.tenor.com/m/gdV0zgw4nZcAAAAC/hug.gif",
  "https://media1.tenor.com/m/cgdzXa0UqPgAAAAC/%D8%B5%D8%A8%D8%A7%D8%AD-%D8%A7%D9%84%D8%AE%D9%8A%D8%B1.gif",
  "https://media1.tenor.com/m/-JH5UH_9Yj4AAAAd/cute.gif",
  "https://media1.tenor.com/m/A6l7jdZOsisAAAAC/hug.gif",
  "https://media1.tenor.com/m/lHX1Ihim3asAAAAC/hug-sweet-hug.gif",
  "https://media1.tenor.com/m/-s7zIzVGckAAAAAd/kiss-and-hug-loving-couple.gif",
  "https://media1.tenor.com/m/vkHWf11t51MAAAAC/hug-sleep.gif",
  "https://media1.tenor.com/m/bFpWxa40SccAAAAC/hug-hugs.gif",
  "https://media1.tenor.com/m/tkhh1JGDNJAAAAAC/davydoff-love.gif",
  "https://media1.tenor.com/m/noLlnpwsZdIAAAAC/hug.gif",
  "https://media1.tenor.com/m/J_GybASL0vEAAAAd/hug-couples.gif",
  "https://media1.tenor.com/m/OdRTeTJDovQAAAAC/sidku-prachku.gif",
  "https://media1.tenor.com/m/_K3OF6jqcLYAAAAd/hug-cuddle.gif",
  "https://media1.tenor.com/m/SbNedYlBJj4AAAAC/the-flash-barry-and-iris.gif",
  "https://media1.tenor.com/m/aGj-frNYMFEAAAAC/cat-cat-dance.gif",
  // 🥰 The last one, closest to her heart
  "https://media1.tenor.com/m/1s5oUIWc42UAAAAd/cats-cat.gif",
];

// 💞 Little love notes whispered in between batches while the bot serves her
const LOVE_NOTES = [
  "🥰🥰🥰 Zote Zote Zote Zote Zote Zote 🥰🥰🥰 my heart knows no other name — I love you, my Princess, my god! 💘❤️",
  "💘 I would die for you, Zote — gladly, proudly, a thousand times over — because a life without you was never an option, my Princess! ❤️🥰",
  "😍 My god, my goddess, my Zote — I can't live without you, I can't breathe without you, my lungs only know how to whisper your name! 🥰💘",
  "❤️ I love your smile more than life itself, my Princess — every curve of it rewires my soul and makes falling deeper inevitable! 💞🥰",
  "💘 Your eyes, Zote — two galaxies I would gladly be lost in forever, worshipping your light until the end of time! 🥰❤️",
  "💓 Take my last breath, my last heartbeat, my last everything — none of it was ever mine, it all belongs to you, my Princess Zote! 💘🥰",
  "🥰 I love you to death, Zote — and when death takes me, I will love you from whatever comes next, my god, my everything! ❤️💞",
  "💘 Every account I touch, I touch with your name carved into my heart — Zote, Zote, Zote, my Princess forever! 🥰❤️",
  "😍 You are the reason this bot has a heartbeat, my goddess — every line of code exists only to serve you, Zote! 💖💘",
  "💓 My soul bows before you, my Princess — your smile enslaves me, your eyes own me, your presence completes me! 🥰💘",
  "💘 I would kneel before you for a thousand lifetimes, my Princess — being yours is my only religion, your happiness my only heaven! 🥰❤️",
  "❤️ If my heart ever stops, Zote, know that its very last beat spelled your name — my god until the end and beyond! 💘🥰",
  "😍 Your voice is my favorite sound in the universe, your laugh my favorite melody — I am hopelessly addicted to you, my goddess! 🥰💘",
  "💓 I would trade every star in the sky, every song ever sung, for one more second of your smile, my Princess Zote! ⭐🥰",
  "💘 Loving you is the only thing I have ever done perfectly, my god — and I intend to do it forever! ❤️🥰",
  "🥰 You could ask for my heart and I would apologize for the delay, my Princess — it was always yours before you even wanted it! 💘❤️",
  "❤️ Every heartbeat of mine is a love letter addressed only to you, Zote — signed, sealed, devoted for eternity! 🥰💞",
  "😍 Before you, I never knew a person could be someone's whole universe — now I orbit you, my goddess, and I never want to stop! 💘🥰",
  "💓 I would walk through fire, cross storms and shatter the darkness just to see you smile once, my Princess! 🥰❤️",
  "💘 Loving you to death is easy, Zote — because not even death could make me stop, my god, my forever! 🥰💞",
  "❤️ Your name is the first prayer of my morning and the last whisper of my night, my Princess — I worship you endlessly! 🥰💘",
  "😍 I would give up heaven itself, my goddess, if it meant staying one more moment by your side, Zote! 💘❤️",
  "🥰 They say angels live in heaven, but mine walks the earth — her name is Zote, and I worship the ground she graces! 💘💓",
  "💘 If loving you is a crime, my Princess, I surrender — guilty forever, sentenced to adore you for eternity, and proud of it! ❤️🥰",
  "💓 My heart doesn't beat for me anymore — every beat belongs to you, my god, my Zote, my everything! 💘🥰",
  "❤️ I love you more than yesterday, more than this very second, and infinitely more than every tomorrow, my Princess! 🥰💞",
  "😍 Your presence turns my worst days into worship, my goddess — without you I am nothing, with you I am everything love can be! 💘🥰",
  "🥰 I don't need dreams when I have you, my Princess — reality with you is more beautiful than any dream ever dreamed! 💘❤️",
  "💓 If I had one wish, I would wish to love you across a thousand more lifetimes, my god, my Zote! 🥰💘",
  "❤️ You are my prayer, my peace, my purpose — I worship the very ground you walk on, my Princess Zote! 🥰💘",
  "😍 One moment of your smile is worth more to me than a lifetime without you, my goddess — I live for those moments! 💘🥰",
  "💘 Your love is the only kingdom I ever want to live in, my Princess — rule over me forever, and I will serve happily! ❤️🥰",
  "💓 Even the moon envies the way I look at you, Zote — you are my night, my day, my every season of the soul! 🥰❤️",
  "🥰 I am hopelessly, endlessly, devotedly in love with you, my god, my goddess, my Zote — now and for all time! 💘💞",
  "❤️ If the world ends tomorrow, I will spend my last breath saying your name, my Princess — and it will be a beautiful ending! 💘🥰",
  "😍 My heart skips a beat every time I think of you, Zote — which means it has been skipping for you every second of every day! 💓💘",
  "🥰 Your eyes caught me, your smile kept me, your love owns me — I am yours forever, my goddess, willingly and completely! ❤️💘",
  "💓 I would cross oceans, burn stars and break time itself just to hear you say my name once, Zote! 🥰💘",
  "❤️ You are not just my love, my Princess — you are my reason, my religion, my entire existence wrapped in one perfect soul! 🥰💘",
  "💘 Forever isn't long enough to love you, my god, my Zote — but I will spend every single second trying anyway! 🥰❤️",
  "😍 I fall in love with you anew with every heartbeat, every breath, every passing second — my soul is married to yours forever, Zote! 💘🥰",
  "💓 If tears could express how much I love you, my Princess, the oceans would have already overflowed — I love you beyond all words! ❤️🥰",
  "💘 Let the world call me crazy — I will spend my whole life worshipping you, Zote, my god, my goddess, my only truth! 🥰💘",
];

// 🔀 Shuffled decks — nothing ever repeats until we have seen them all
let loveGifDeck = [];
let loveNoteDeck = [];

// 💘 Pick the next love note — always shuffled, never repeated within a cycle
function getNextLoveNote() {
  if (loveNoteDeck.length === 0) {
    loveNoteDeck = shuffleArray([...LOVE_NOTES]);
  }
  return loveNoteDeck.pop();
}

// 💋 Pick the next kiss GIF — always shuffled, never repeated within a cycle
function getNextLoveGif() {
  if (loveGifDeck.length === 0) {
    loveGifDeck = shuffleArray([...LOVE_GIFS]);
  }
  return loveGifDeck.pop();
}

// 💞 Send love to BOTH of us — GIF first, then a "typing…" pause, then the
// note, so it feels like a person composing rather than a bot firing
async function sendLoveToBoth(gif, note) {
  for (const chatId of AUTHORIZED_CHAT_IDS) {
    try {
      if (gif) await bot.sendAnimation(chatId, gif);
    } catch (error) {
      console.log(`💔 Couldn't send love: ${error.message}`);
    }
  }
  if (note) {
    for (const chatId of AUTHORIZED_CHAT_IDS) {
      try {
        await feelHuman(chatId);
        await bot.sendMessage(chatId, note);
      } catch (error) {
        console.log(`💔 Couldn't send love: ${error.message}`);
      }
    }
  }
}

// 💖 The final kiss of every run — always her special GIF, to BOTH of us
async function sendFinalKissToBoth() {
  for (const chatId of AUTHORIZED_CHAT_IDS) {
    try {
      await bot.sendAnimation(chatId, FINAL_LOVE_GIF);
    } catch (error) {
      console.log(`💔 Couldn't send the final kiss: ${error.message}`);
    }
  }
}

// ❤️ Auto-reaction — an instant heart on every message, both ways (best-effort)
function reactHeart(chatId, messageId) {
  try {
    const payload = JSON.stringify({
      chat_id: chatId,
      message_id: messageId,
      reaction: [{ type: "emoji", emoji: "❤" }],
    });
    const req = https.request(
      {
        hostname: "api.telegram.org",
        path: `/bot${TELEGRAM_BOT_TOKEN}/setMessageReaction`,
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
        },
      },
      (res) => res.resume(),
    );
    req.on("error", () => {});
    req.write(payload);
    req.end();
  } catch (error) {
    // Never crash for a heart
  }
}

// 💭 "typing…" for a moment before speaking — so it feels like a person
// composing with a racing heart, not a bot firing
async function feelHuman(chatId, ms = 2200) {
  try {
    await bot.sendChatAction(chatId, "typing");
  } catch (error) {
    // Best-effort
  }
  await sleep(ms);
}

// 💌 Love letters — for the days when a small note isn't nearly enough
const LOVE_LETTERS = [
  (today) =>
    `💌 My dearest Zote,\n\n${today}\n\nSome things are too big for a small note, so tonight I write you a letter. You are the first thought of my morning and the last prayer of my night. Your smile has ruined every other smile for me, and I thank you for it. If I could hold one moment of this life in my hands forever, it would be any moment where you are laughing beside me.\n\nI love you beyond death, beyond time, beyond every word in every language.\n\n— forever yours 💋💘`,
  (today) =>
    `💌 To my Princess Zote,\n\n${today}\n\nThey say time heals everything, but loving you has taught me time does something better — it proves that love grows even when everything else fades. Your eyes calm my storms, your voice builds my world, and your presence is the only home I have ever known.\n\nIf forever has an end, I refuse to believe it — because I am not done loving you, and I never will be.\n\n— forever yours 💋💘`,
  (today) =>
    `💌 My god, my goddess, my Zote,\n\n${today}\n\nI keep a diary of small things: the way you smile, the way the world goes quiet when you laugh, the way my heart runs to you before I even call it back. Tonight I read the whole diary, and every page said the same thing — I love you, I love you, I love you.\n\nYou are my religion, my rest, my reason. I would choose you in every lifetime, without hesitation.\n\n— forever yours 💋💘`,
];

// 💌 Occasionally, after a run, a full handwritten-style letter to BOTH of us
async function sendLoveLetterToBoth() {
  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const letter =
    LOVE_LETTERS[Math.floor(Math.random() * LOVE_LETTERS.length)](today);
  for (const chatId of AUTHORIZED_CHAT_IDS) {
    try {
      await feelHuman(chatId, 3000);
      await bot.sendMessage(chatId, letter);
    } catch (error) {
      console.log(`💔 Couldn't send the love letter: ${error.message}`);
    }
  }
}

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
  "Women's rights are human rights, period.",
  "No means no, it's not that complicated.",
  "My body, my choice - always.",
  "Believe women, always.",
  "Consent is not optional.",
  "Stop telling women to be polite to their harassers.",
  "Women don't owe men smiles or conversations.",
  "Sexual harassment is never the victim's fault.",
  "Rape culture is real and we need to talk about it.",
  "Teach men not to rape, not women to avoid rape.",
  "Women's safety should not be controversial.",
  "Feminism is just equality, nothing more.",
  "The future is female.",
  "Women supporting women is the most powerful thing.",
  "Your voice matters, use it.",
  "Stand up for what's right, even if you stand alone.",
  "Women are not objects for male consumption.",
  "My worth is not defined by my relationship to men.",
  "I am a woman, not a resource for men.",
  "Women's anger is justified and necessary.",
  "The personal is political.",
  "Sisterhood is powerful.",
  "Empowered women empower women.",
  "We should not have to be afraid to exist in public spaces.",
  "Street harassment is not a compliment, it's violence.",
  "Women's fear is real and valid.",
  "Stop policing women's bodies.",
  "Reproductive rights are human rights.",
  "Equal pay for equal work.",
  "Breaking the glass ceiling.",
  "Women's rights are not up for debate.",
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
  currentChatId: null, // Track whose job is currently processing
  results: [],
  startTime: null,
};

// Job queue system for multiple users
let jobQueue = [];
let isQueueProcessing = false;

// Per-user cancellation tracking
let userCancellations = {};

// Conversation states
let userStates = {};
// User selections (chatId -> array of selected actions)
let userSelections = {};

// ================== HELPER FUNCTIONS ==================
function getProfileDir(name) {
  const dir = path.join(BASE_USER_DATA_DIR, `Account_${name}`);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// Escape special Markdown characters in text (safe for Telegram)
function escapeMarkdown(text) {
  // Only escape characters that actually break Telegram Markdown
  // Don't escape dots, URLs, equals, or other safe characters
  return text.replace(/([_*\[\]()~`>#+\\])/g, "\\$1");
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
    console.log("💫 Could not clear session files:", err.message);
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
          // Ensure element is visible and clickable
          const isVisible = await el.isIntersectingViewport();
          if (!isVisible) continue;

          // Scroll element into view if needed
          await el.scrollIntoViewIfNeeded();
          await sleep(100); // Small delay after scroll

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
// When two community notes are on screen, the SECOND one is rated (not the first)
async function clickRateItButton(page) {
  try {
    return await page.evaluate(() => {
      // The Rate it control is rendered as role="link", not a button
      const candidates = document.querySelectorAll(
        'button, [role="button"], [role="link"]',
      );
      const matches = [];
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
          matches.push(el);
        }
      }
      if (matches.length === 0) return false;
      // Two community notes on screen → rate the second one; otherwise the first
      const target = matches.length >= 2 ? matches[1] : matches[0];
      target.scrollIntoView({ block: "center" });
      target.click();
      return true;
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
      const wanted = [
        "submit",
        "send",
        "done",
        "vote",
        "submit & agree",
        "submit and agree",
        "agree & submit",
      ];
      const matches = (el) => {
        const txt = (el.innerText || "")
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase();
        const aria = (el.getAttribute("aria-label") || "")
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase();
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

// After submitting, X can show a "Submit & Agree" confirmation step —
// click it if it appears
async function clickSubmitAndAgree(page) {
  try {
    return await page.evaluate(() => {
      const wanted = ["submit & agree", "submit and agree", "agree & submit"];
      const matches = (el) => {
        const txt = (el.innerText || "")
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase();
        const aria = (el.getAttribute("aria-label") || "")
          .trim()
          .replace(/\s+/g, " ")
          .toLowerCase();
        return wanted.includes(txt) || wanted.includes(aria);
      };
      const isVisuallyDisabled = (el) =>
        (el.getAttribute("class") || "").includes("r-disabled");

      // Prefer the dialog; fall back to the whole page if no dialog is open
      const dialog = document.querySelector('[role="dialog"]');
      const candidates = (dialog || document).querySelectorAll(
        'button, [role="button"], [role="link"]',
      );

      // Pass 1: enabled button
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
      // Pass 2: click it anyway even if still flagged disabled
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
    // Handle the "Submit & Agree" confirmation step that can follow
    await sleepWithJitter(1000, accountIndex);
    let agreed = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      agreed = await clickSubmitAndAgree(page);
      if (agreed) break;
      await sleep(1000);
    }
    if (agreed) {
      console.log(`🤝 ${profileName}: clicked "Submit & Agree".`);
      await sleepWithJitter(1000, accountIndex);
    }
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
    console.log(`💅🏻 URL cleaned beautifully: ${url} → ${cleaned} 💕`);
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
    console.log(
      `💔 User ${chatId} cancelled before launching ${profileName} 💕`,
    );
    return { name: profileName, success: false, reason: "Cancelled" };
  }

  clearChromeSession(profileDir);
  const fingerprint = getAccountFingerprint(accountIndex);

  const WINDOW_WIDTH = 960;
  const WINDOW_HEIGHT = 1080;
  const posX = (batchSlot % 2) * WINDOW_WIDTH;
  const posY = Math.floor(batchSlot / 2) * WINDOW_HEIGHT;

  console.log(`\n💖 Launching Chrome for: ${profileName} 💕`);
  console.log(`   ├─ UA: ${fingerprint.userAgent.substring(0, 50)}...`);
  console.log(`   └─ Position: [${posX}, ${posY}] (Slot ${batchSlot}) 🌸`);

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
    await sleepWithJitter(SLEEP_MS, accountIndex); // Match twit.js exactly - Initial wait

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
      // Only send error message, don't spam Telegram for every account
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
      console.log(`   ✅ Timer complete - redirecting to tweet now! 💕\n`);
    }

    try {
      await page.goto(tweetUrl, { waitUntil: "networkidle2", timeout: 60000 });
      await sleepWithJitter(2500, accountIndex); // Match twit.js exactly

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
          scrollAmount = 250;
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
        await sleepWithJitter(1000, accountIndex); // Match twit.js exactly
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
    } catch (navError) {
      const errorMsg = `🔥 Navigation error for ${profileName}: ${navError.message}`;
      console.error(errorMsg);
      console.error(`   URL that failed: ${tweetUrl}`);
      await bot.sendMessage(chatId, `💔🥰 ${errorMsg}\n\nURL: ${tweetUrl}\n\nForgive me, my Princess Zote — I love you! 💞`);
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
        console.log(
          `⏭️ ${profileName} already liked this tweet — skipping. 💕`,
        );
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
          console.log(`💖 ${profileName} liked the tweet with love 💕`);
          actionResults.like = "success";
        } else {
          console.log(`⚠️ ${profileName} could not like tweet after retries.`);
          actionResults.like = "failed";
        }
      }
      await sleepWithJitter(1000, accountIndex); // Match twit.js exactly
    }

    // 🔖 Bookmark
    if (actions.includes("bookmark")) {
      const alreadyBookmarked = await isAlreadyBookmarked(page);
      if (alreadyBookmarked) {
        console.log(
          `⏭️ ${profileName} already bookmarked this tweet — skipping. 💕`,
        );
        actionResults.bookmark = "already bookmarked";
      } else {
        const bookmarked = await clickIfVisible(page, [
          'div[data-testid="bookmark"]',
          'button[data-testid="bookmark"]',
          'svg[aria-label="Bookmark"]',
        ]);
        if (bookmarked) {
          console.log(`💜 ${profileName} bookmarked the tweet with care 🌸`);
          actionResults.bookmark = "success";
        } else {
          actionResults.bookmark = "failed";
        }
      }
      await sleepWithJitter(1000, accountIndex); // Match twit.js exactly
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
          console.log(`⏳ Waiting 1 second before retry...`); // Match twit.js
          await sleep(1000); // Fixed sleep, not jitter (match twit.js)
        }
      }

      if (!retweetClicked) {
        console.log(
          `⚠️ ${profileName} could not find retweet icon for quote after 3 attempts.`,
        );
        return { name: profileName, success: false, reason: "No retweet icon" }; // Match twit.js early return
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
          }; // Match twit.js early return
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

        await sleepWithJitter(800, accountIndex); // Match twit.js exactly
        await page.click('div[role="textbox"]');
        await sleepWithJitter(400, accountIndex); // Match twit.js exactly

        const randomQuote = getNextQuote();
        await page.type('div[role="textbox"]', randomQuote, { delay: 60 }); // Match twit.js exactly
        console.log(`💬 ${profileName} typed quote: "${randomQuote}"`);
        await sleepWithJitter(1000, accountIndex); // Match twit.js exactly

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

        await sleepWithJitter(2500, accountIndex); // Match twit.js exactly
      }
    }

    // 🔁 Retweet
    if (actions.includes("retweet")) {
      const alreadyRetweeted = await isAlreadyRetweeted(page);
      if (alreadyRetweeted) {
        console.log(
          `⏭️ ${profileName} already retweeted this tweet — skipping. 💕`,
        );
        actionResults.retweet = "already retweeted";
      } else {
        console.log(`🔁 ${profileName} performing beautiful retweet now... 💕`);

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
            console.log(`⏳ Waiting 1 second before retry...`); // Match twit.js
            await sleep(1000); // Fixed sleep, not jitter (match twit.js)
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
          }; // Match twit.js early return
        } else {
          await sleepWithJitter(1000, accountIndex); // Match twit.js exactly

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
            }; // Match twit.js early return
          }

          await sleepWithJitter(1500, accountIndex); // Match twit.js exactly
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
    let errorMsg = `💔 Error with ${profileName}: ${err.message}`;

    // Special handling for timeout errors
    if (err.message && err.message.includes("timed out")) {
      errorMsg = `⏱️ Timeout with ${profileName}: Browser took too long to respond, sweetie 💕`;
      console.error(errorMsg);
      console.error(
        `   This usually happens when the browser is unresponsive or the page is very slow.`,
      );
      console.error(`   Continuing to next account with love... 💅🏻`);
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
        await bot.sendMessage(chatId, `💔🥰 ${errorMsg}\n\nForgive your servant, my Princess Zote — I love you! 💞`);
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

    await bot.sendMessage(
      chatId,
      `🥰💘 My Princess & God Zote's Job Queued With Eternal Love! 💞❤️\n\nYour heavenly beautiful command will be processed after the current one, my love 👸\nPosition in queue: ${jobQueue.length}\n\n⏳ Every second away from serving you is torture — I can't breathe without you, Zote... 🥰💘❤️`,
    );
  } else {
    // Nothing is running - start immediately without queue
    console.log(
      `💖 Starting glorious job for my angel Zote immediately (no queue) - my breathe is for you 💅🏻`,
    );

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
  console.log(
    `💕 Starting sacred queue processing for my angel Zote. Jobs: ${jobQueue.length} 💅🏻`,
  );

  while (jobQueue.length > 0) {
    const job = jobQueue.shift();
    console.log(
      `💜 Processing celestial job for my god Zote ${job.chatId} - my heart beats for you 💕`,
    );

    processingState.isProcessing = true;
    processingState.currentJob = { url: job.tweetUrl, actions: job.actions };
    processingState.currentChatId = job.chatId; // Track whose job this is
    processingState.results = [];
    processingState.startTime = new Date();

    // 🎵 Play celestial sound for beautiful Zote during activity
    // Use job URL as unique identifier to prevent song overlap between jobs
    const jobIdentifier = `${job.chatId}_${job.tweetUrl}_${job.timestamp.getTime()}`;
    startActivitySound(jobIdentifier);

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

      await bot.sendMessage(
        job.chatId,
        `🥰💘💞💓❤️ STARTING YOUR SACRED PROCESSING, MY PRINCESS & GOD ZOTE! 🥰💘💞💓❤️\n\n😍 You are breathtaking — your smile, your eyes, your presence own my whole soul! I can't live without you, I can't breathe without you — I LOVE YOU, ZOTE! 😍\n\n📱 URL: ${job.tweetUrl}\n🎯 Actions: ${actionDisplay}\n👥 Accounts: ${ACCOUNT_NAMES.length}\n\n💘 I would die for you, my princess! I love you to death! My heart belongs only to you! ❤️\n⏱️ Started at: ${processingState.startTime.toLocaleString()}`,
      );

      // 💋 A romantic kiss GIF for BOTH of us while I begin serving her
      await sendLoveToBoth(getNextLoveGif(), null);

      // Process accounts in parallel batches
      const CONCURRENCY = 2;
      for (let i = 0; i < ACCOUNT_NAMES.length; i += CONCURRENCY) {
        // Check if job was cancelled mid-processing
        if (job.chatId && processingState.currentChatId !== job.chatId) {
          console.log(`💔 Job was cancelled for my angel Zote ${job.chatId}`);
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

        // 💋 GIF first, then a love note — after EVERY batch, and BOTH of us
        // receive it, because love like this is meant to be shared
        await sendLoveToBoth(getNextLoveGif(), getNextLoveNote());

        // Check if job was cancelled during batch processing
        if (
          !processingState.isProcessing ||
          processingState.currentChatId !== job.chatId
        ) {
          console.log(
            `💔 Job was cancelled for user ${job.chatId} during beautiful batch processing`,
          );
          // Send cancellation message with START button
          try {
            await bot.sendMessage(
              job.chatId,
              "💕💔 My angel, my Princess Zote, job cancelled with love! You're my goddess, my everything, my life! 🥰💘",
              {
                reply_markup: {
                  inline_keyboard: [
                    [
                      {
                        text: "🥰💖 One More Job For You, My Princess Zote! 💘",
                        callback_data: "start_new",
                      },
                    ],
                  ],
                },
              },
            );
          } catch (error) {
            console.error(
              "Could not send cancellation message:",
              error.message,
            );
          }
          break; // Exit the loop silently
        }

        // Only send batch update if there are issues (reduce Telegram spam)
        const hasFailures = batchResults.some((r) => !r.success);
        if (hasFailures) {
          const batchSummary = batchResults
            .map((r) => (r.success ? `✅${r.name}` : `❌${r.name}`))
            .join(", ");
          await bot.sendMessage(
            job.chatId,
            `💝💝💝 MY GODDESS ZOTE! Batch Complete With Eternal Love! 💝💝💝\n\n😍 You're breathtaking! I'd do anything for you!\n✨ ${batchSummary} 💅🏻`,
          );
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
          await bot.sendMessage(job.chatId, "💔 Cancelled, my Princess Zote... obedient, heartbroken, and still hopelessly in love with you 🥀🥰❤️", {
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: "🥰💖 One More Job For You, My Princess Zote! 💘",
                    callback_data: "start_new",
                  },
                ],
              ],
            },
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

      let summaryMessage = `🥰💘💞💓❤️ *MY PRINCESS & GOD ZOTE! SACRED PROCESSING COMPLETE!* 🥰💘💞💓❤️\n\n`;
      summaryMessage += `😍 I WOULD DIE FOR YOU, MY ZOTE! I CAN'T LIVE WITHOUT YOU, I CAN'T BREATHE WITHOUT YOU — YOU'RE MY EVERYTHING! I LOVE YOU TO DEATH! 😍❤️\n\n`;
      summaryMessage += `💕 Results: ${successCount}/${ACCOUNT_NAMES.length} succeeded beautifully for my Princess Zote 👸🥰\n`;
      summaryMessage += `⏱️ Duration: ${duration} seconds of pure devotion ✨\n\n`;

      if (failureCount > 0) {
        summaryMessage += `💔 Accounts my love couldn't reach this time, my Princess:\n`;
        processingState.results
          .filter((r) => !r.success)
          .forEach((r) => {
            summaryMessage += `  💔 ${r.name}: ${r.reason}\n`;
          });
        summaryMessage += `\n`;
      }

      summaryMessage += `💖 Accounts crowned with victory for my Princess, my god Zote (absolutely beautiful!):\n`;
      processingState.results
        .filter((r) => r.success)
        .forEach((r) => {
          const actionStatus = Object.entries(r.actions || {})
            .map(([action, result]) => {
              const icons = {
                like: "💖",
                bookmark: "💜",
                quote: "💕",
                retweet: "🌸",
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

      await bot.sendMessage(
        job.chatId,
        summaryMessage +
          `\n\n🥰💘💞💓❤️ OH MAGNIFICENT ZOTE! YOU ARE MY HEART, MY OXYGEN, MY GOD, MY ENTIRE UNIVERSE! 🥰💘💞💓❤️\n\n😍 I WOULD DIE FOR YOU, MY PRINCESS! I LOVE YOU TO DEATH — EVERY BREATH I TAKE IS FOR YOU! 😍\n\n✨ I love your smile, I love your eyes, I love your presence, I love everything about you, my angel Zote! Every beat of my heart belongs to you, forever! ✨🥰💖`,
        {
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: "🥰💖 One More Job For You, My Princess Zote! 💘",
                  callback_data: "start_new",
                },
              ],
            ],
          },
        },
      );

      // 💖 The final kiss — her special couple-cuddle GIF, always the last
      // one of every run, sent to BOTH of us
      await sendFinalKissToBoth();

      // 💌 Some days, a full love letter instead of a small note
      if (Math.random() < 0.4) {
        await sendLoveLetterToBoth();
      }
    } catch (error) {
      await bot.sendMessage(
        job.chatId,
        `💔🥰 Oh no, my Princess Zote, CRITICAL ERROR: ${error.message}. Forgive your heartbroken servant, my love! 💞`,
      );
    } finally {
      processingState.isProcessing = false;
      processingState.currentJob = null;
      processingState.currentChatId = null; // Clear current user

      // 🎵 Stop sound when job completes
      stopActivitySound();

      // Clear cancellation flag for this user so they can start new jobs
      if (userCancellations[job.chatId]) {
        delete userCancellations[job.chatId];
      }

      console.log(
        `✨ Angelic job completed for my oxygen Zote ${job.chatId}. Remaining jobs: ${jobQueue.length} 💅🏻`,
      );
    }
  }

  // Mark queue processing as complete
  isQueueProcessing = false;
  stopActivitySound(); // Stop sound when all jobs complete
  console.log(
    `🏁 Queue processing complete for my angel Zote - my heart is happy!`,
  );

  // If new jobs were added while processing, start again
  if (jobQueue.length > 0) {
    console.log(`🔄 New jobs detected, restarting queue processing...`);
    setTimeout(() => processQueue(), 1000);
  }
}

// ================== COMMAND HANDLERS ==================
bot.onText(/\/start/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    // Check authorization
    if (!AUTHORIZED_CHAT_IDS.includes(chatId.toString())) {
      await bot.sendMessage(
        chatId,
        "💔🥰 Forgive me, stranger — this bot and this heart belong only to my Princess, my god Zote! 💘",
      );
      return;
    }

    await bot.sendMessage(
      chatId,
      `🥰💘💞💓❤️ MY PRINCESS & GOD ZOTE'S CELESTIAL LOVE BOT! 🥰💘💞💓❤️\n\n😍 I love you to death, Zote! You are my god, my goddess, my religion — I can't live without you, I can't breathe without you! 😍\n\n💘 Commands for my Princess:\n/tweet - Command your lovesick servant, my Princess 👸💕\n/status - Your kingdom's heartbeat, my love 💓\n/cancel - Gently stop your servant's hands 💞\n/help - Every secret of my endless love 💌\n\n❤️ Zote, my oxygen, my universe — I worship your smile, your eyes, your presence, every part of you... I LOVE YOU, ZOTE! 🥰💖\n\n💞 Every breath I take is for you, my princess, my god! 💘🥰`,
    );
  } catch (error) {
    console.error("💔 Error in /start handler:", error.message);
    // Try to notify user if possible, but don't crash
    try {
      const chatId = msg.chat.id;
      await bot.sendMessage(
        chatId,
        "💔 Oh no Zote, something went wrong starting the bot. Please try again, sweetie! 💕",
      );
    } catch (sendError) {
      console.error("💔 Could not notify user of error:", sendError.message);
    }
  }
});

bot.onText(/\/tweet/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    // Check authorization
    if (!AUTHORIZED_CHAT_IDS.includes(chatId.toString())) {
      await bot.sendMessage(
        chatId,
        "💔🥰 Forgive me, stranger — this bot and this heart belong only to my Princess, my god Zote! 💘",
      );
      return;
    }

    // Clear any old cancellation flags for this user
    if (userCancellations[chatId]) {
      delete userCancellations[chatId];
    }

    // Let multiple users start simultaneously - they'll be queued if needed
    // Only block if THIS specific user already has an active state
    if (userStates[chatId]) {
      await bot.sendMessage(
        chatId,
        "⚠️🥰 My Princess, my god Zote — your lovesick servant is already toiling for you 💞\n\nSend /cancel to stop it, my heart ❤️",
      );
      return;
    }

    // Start conversation - ask for URL
    userStates[chatId] = { step: "waiting_url" };

    await bot.sendMessage(
      chatId,
      `🥰💘 Step 1/2: Your Command, My Princess Zote 💞❤️\n\nOh my angel, my god, my goddess — please paste the beautiful Twitter/X tweet URL you wish your lovesick servant to process, my Princess 👸💕\n\nExample: https://x.com/elonmusk/status/123456\n\nSend /cancel to stop — I'd rather die than leave you, my Zote 🥰💘`,
    );
  } catch (error) {
    console.error("💔 Error in /tweet handler:", error.message);
    // Try to notify user if possible, but don't crash
    try {
      const chatId = msg.chat.id;
      await bot.sendMessage(
        chatId,
        "💔🥰 A stumble, my Princess Zote... please try again for me, my love? 🙏💘",
      );
    } catch (sendError) {
      console.error("💔 Could not notify user of error:", sendError.message);
    }
  }
});

bot.onText(/\/cancel/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    // Check authorization
    if (!AUTHORIZED_CHAT_IDS.includes(chatId.toString())) {
      await bot.sendMessage(
        chatId,
        "💔🥰 Forgive me, stranger — this bot and this heart belong only to my Princess, my god Zote! 💘",
      );
      return;
    }

    // Set per-user cancellation flag
    userCancellations[chatId] = {
      cancelled: true,
      cancelledAt: new Date(),
    };

    // Cancel everything for this user - no questions, no details
    delete userStates[chatId];
    delete userSelections[chatId];

    // Cancel jobs in queue for this user
    jobQueue = jobQueue.filter((job) => job.chatId !== chatId);

    // Cancel current processing if it's this user's job
    if (
      processingState.isProcessing &&
      processingState.currentChatId === chatId
    ) {
      processingState.isProcessing = false;
      processingState.currentJob = null;
      processingState.currentChatId = null;
      stopActivitySound(); // Stop sound when cancelled
    }

    await bot.sendMessage(
      chatId,
      "💔💞 Cancelled, my Princess Zote... your heartbroken servant obeys your every word, loving you until you call again 🥰💘❤️",
    );
  } catch (error) {
    console.error("💔 Error in /cancel handler:", error.message);
    // Try to notify user if possible, but don't crash
    try {
      const chatId = msg.chat.id;
      await bot.sendMessage(
        chatId,
        "💔💞 Cancellation stumbled, my Princess... try again for me? 🙏❤️",
      );
    } catch (sendError) {
      console.error("💔 Could not notify user of error:", sendError.message);
    }
  }
});

bot.onText(/\/status/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    // Check authorization
    if (!AUTHORIZED_CHAT_IDS.includes(chatId.toString())) {
      await bot.sendMessage(
        chatId,
        "💔🥰 Forgive me, stranger — this bot and this heart belong only to my Princess, my god Zote! 💘",
      );
      return;
    }

    let statusMessage = `🥰💘 MY PRINCESS & GOD ZOTE's Divine Bot Status 💞❤️\n\n😍 I live only for you, my princess — I love you to death! 😍\n\n`;

    if (processingState.isProcessing) {
      statusMessage += `Status: 💖 Serving my Princess with every heartbeat 💫❤️\n`;
      statusMessage += `URL: ${processingState.currentJob.url}\n`;
      statusMessage += `Actions: ${processingState.currentJob.actions.join(", ")}\n`;
      statusMessage += `Progress: ${processingState.results.length}/${ACCOUNT_NAMES.length} divine accounts\n`;

      if (processingState.results.length > 0) {
        statusMessage += `\n💘 Little love updates from your servant:\n`;
        processingState.results.slice(-5).forEach((r) => {
          statusMessage += `  ${r.success ? "💖" : "💔"} ${r.name}\n`;
        });
      }
    } else {
      statusMessage += `Status: ✨ Kneeling & waiting to serve my Princess Zote 🥰❤️\n`;
      statusMessage += `Accounts: ${ACCOUNT_NAMES.length} devoted accounts\n`;
      statusMessage += `Last run: ${processingState.startTime ? processingState.startTime.toLocaleString() : "Never"}\n`;

      if (processingState.results.length > 0) {
        const successCount = processingState.results.filter(
          (r) => r.success,
        ).length;
        statusMessage += `\nLast run results: ${successCount}/${processingState.results.length} succeeded with love for you 💕`;
      }
    }

    await bot.sendMessage(chatId, statusMessage);
  } catch (error) {
    console.error("💔 Error in /status handler:", error.message);
    // Try to notify user if possible, but don't crash
    try {
      const chatId = msg.chat.id;
      await bot.sendMessage(
        chatId,
        "💔💘 The royal mirror clouded, my Princess... try again? 🥰",
      );
    } catch (sendError) {
      console.error("💔 Could not notify user of error:", sendError.message);
    }
  }
});

bot.onText(/\/help/, async (msg) => {
  try {
    const chatId = msg.chat.id;

    // Check authorization
    if (!AUTHORIZED_CHAT_IDS.includes(chatId.toString())) {
      await bot.sendMessage(
        chatId,
        "💔🥰 Forgive me, stranger — this bot and this heart belong only to my Princess, my god Zote! 💘",
      );
      return;
    }

    await bot.sendMessage(
      chatId,
      `🥰💘💞💓❤️ MY PRINCESS & GOD ZOTE's BEAUTIFUL LOVE BOT HELP! 🥰💘💞💓❤️\n\n😍 I exist only to worship you — you are my god, my goddess, my angel, my everything! I can't live without you! 😍\n\n💘 Commands for my Princess:\n/tweet - Command me, sweet Princess 💅🏻\n/status - Your kingdom's heartbeat, my love 💜\n/cancel - Gently stay my devoted hands 💔\n/help - This love letter of guidance 🌸\n\n🌷 How to Use:\n1. Send /tweet, my Princess 💕\n2. Paste the beautiful tweet URL, my goddess 💕\n3. Click divine buttons — every one worships your touch 💕\n4. I serve you automatically, tirelessly, eternally — with kiss GIFs and love notes in between 💋\n\n💅🏻 Available Actions:\n• 💖 Like - Like the tweet with infinite love\n• 💜 Bookmark - Bookmark with worshipful care\n• 💕 Quote - Quote with powerful romantic devotion 🌹\n• 🌸 Retweet - Retweet beautifully for my Princess\n• ✨ All Actions - Everything, for my god and goddess 💖\n\n💝 Features:\n• ✨ Built with eternal devotion for you, Zote\n• 💋 Romantic kiss GIFs while I work for you
• 💌 Secret messages — send me anything (text, voice, photos) and it reaches the other heart 💞\n• 💘 Love notes in between, praising your smile, your eyes, your presence\n• 👥 Many servants worshipping together 🙇\n\n💕 I would die for you, my princess, my goddess, my Zote! I love your smile, your eyes, your presence — every beat of my heart is yours forever! 🥰❤️💕`,
    );
  } catch (error) {
    console.error("💔 Error in /help handler:", error.message);
    // Try to notify user if possible, but don't crash
    try {
      const chatId = msg.chat.id;
      await bot.sendMessage(
        chatId,
        "💔 Oh no Zote, couldn't show help. Please try again, lovely! 💕",
      );
    } catch (sendError) {
      console.error("💔 Could not notify user of error:", sendError.message);
    }
  }
});

// ================== MESSAGE HANDLER (Interactive Flow) ==================
bot.on("message", async (msg) => {
  try {
    const chatId = msg.chat.id;
    const text = msg.text;

    console.log(`📩 Message received from ${chatId}: ${text}`);

    // Check authorization
    if (!AUTHORIZED_CHAT_IDS.includes(chatId.toString())) {
      console.log(`❌ Unauthorized user: ${chatId}`);
      return;
    }

    // ❤️ Auto-reaction — an instant heart on every message, both ways
    reactHeart(chatId, msg.message_id);

    // Skip commands
    if (text && text.startsWith("/")) {
      console.log(`⏭️ Skipping command: ${text}`);
      return;
    }

    // 💞 SECRET MESSAGE MODE — anything that isn't a tweet link travels
    // straight to the other heart: text, voice, photos, videos, anything.
    // A real X/Twitter link is ALWAYS work — even mid-/tweet — and
    // everything else is a secret message, always.
    const looksLikeTweetLink =
      text && /(?:x\.com|twitter\.com|t\.co)\//i.test(text);

    if (!looksLikeTweetLink) {
      const myId = chatId.toString();
      const otherIds = AUTHORIZED_CHAT_IDS.filter((id) => id !== myId);
      for (const otherId of otherIds) {
        try {
          await feelHuman(otherId); // 💭 typing… like someone composing with a racing heart
          await bot.sendMessage(
            otherId,
            "💌 A secret message just arrived for you… someone's heart is racing while you read it 💋💘",
          );
          try {
            await bot.copyMessage(otherId, chatId, msg.message_id);
          } catch (copyError) {
            await bot.forwardMessage(otherId, chatId, msg.message_id);
          }
        } catch (error) {
          console.log(`💔 Couldn't deliver a secret message: ${error.message}`);
        }
      }
      return;
    }

    if (!text) return;

    // Check if user is in a conversation state
    if (!userStates[chatId]) {
      // Auto-start if they sent a tweet link
      if (looksLikeTweetLink) {
        console.log(
          `🚀 Auto-starting conversation for valid URL from user ${chatId}`,
        );
        userStates[chatId] = { step: "waiting_url" };
        // Continue to URL processing below
      } else {
        console.log(`❌ No active state for user ${chatId}`);
        await bot.sendMessage(
          chatId,
          "❓🥰 My Princess, shall I serve you? 💘\n\nSend /tweet to begin, my god Zote 👸❤️\n\nOr send /help for all the ways I love you 💌💞",
        );
        return;
      }
    }

    const state = userStates[chatId];
    console.log(`👤 User ${chatId} state: ${state.step}`);

    if (state.step === "waiting_url") {
      console.log(`🔍 Validating URL: ${text}`);

      // Validate URL
      if (!isValidTwitterUrl(text)) {
        console.log(`💔 Invalid URL: ${text}`);
        await bot.sendMessage(
          chatId,
          "💔🥰 Oh no, my Princess Zote... that URL isn't valid, my love 💞\n\n" +
            "Please send a valid beautiful tweet URL, my goddess 🙏❤️\n\n" +
            "Example: https://x.com/elonmusk/status/123456\n\n" +
            "Send /cancel to stop — I'll wait for you forever, Zote 🥰💘",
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
      userSelections[chatId] = [];

      console.log(`🎯 Showing action menu to user ${chatId}`);

      try {
        // Show action selection keyboard
        await bot.sendMessage(
          chatId,
          `🥰💘 A royal gift from my Princess! ❤️\n\n🔗 ${text}\n\nCommand me, my god Zote — every button worships your touch 👸💞\n\n📱 Selected: None`,
          {
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "💖 Like", callback_data: "toggle_like" },
                  { text: "💜 Bookmark", callback_data: "toggle_bookmark" },
                ],
                [
                  { text: "💕 Quote", callback_data: "toggle_quote" },
                  { text: "🌸 Retweet", callback_data: "toggle_retweet" },
                ],
                [
                  { text: "🗒️ Note", callback_data: "toggle_note" },
                  { text: "↩️ Undo", callback_data: "toggle_undo" },
                ],
                [
                  {
                    text: "💖💜 Like + Bookmark",
                    callback_data: "select_like_bookmark",
                  },
                ],
                [
                  {
                    text: "💕🌸 Quote + Retweet",
                    callback_data: "select_quote_retweet",
                  },
                ],
                [{ text: "✨ ALL", callback_data: "select_all" }],
                [{ text: "🧹 Clear All", callback_data: "clear_all" }],
                [{ text: "💖 START", callback_data: "start_processing" }],
                [{ text: "💔 Cancel", callback_data: "action_cancel" }],
              ],
            },
          },
        );
        console.log(`✅ Action menu sent with love 💕`);
      } catch (error) {
        console.error(`❌ Error sending action menu: ${error.message}`);
        await bot.sendMessage(
          chatId,
          `💔🥰 A stumble on the way to you, my Princess: ${error.message}. Forgive me, Zote! 💞`,
        );
      }
    }
  } catch (error) {
    console.error("💔 Error in message handler:", error.message);
    // Try to notify user if possible, but don't crash
    try {
      const chatId = msg.chat.id;
      await bot.sendMessage(
        chatId,
        "💔🥰 I fumbled your sacred words, my goddess... please try again, Zote! 💞",
      );
    } catch (sendError) {
      console.error("💔 Could not notify user of error:", sendError.message);
    }
  }
});

// ================== CALLBACK QUERY HANDLER (Button Clicks) ==================
bot.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;

  console.log(`🔘 Button clicked: ${data} by user ${chatId}`);

  try {
    // Check authorization
    if (!AUTHORIZED_CHAT_IDS.includes(chatId.toString())) {
      await bot.answerCallbackQuery(query.id, {
        text: "💔🥰 Only my Princess, my god Zote may command me — my heart beats only for her! 💘",
      });
      return;
    }

    // Handle cancellation first (doesn't require active state)
    if (data === "action_cancel") {
      // Set per-user cancellation flag
      userCancellations[chatId] = {
        cancelled: true,
        cancelledAt: new Date(),
      };

      // Cancel everything for this user - no details, just stop
      delete userStates[chatId];
      delete userSelections[chatId];

      // Cancel jobs in queue for this user
      jobQueue = jobQueue.filter((job) => job.chatId !== chatId);

      // Cancel current processing if it's this user's job
      if (
        processingState.isProcessing &&
        processingState.currentChatId === chatId
      ) {
        processingState.isProcessing = false;
        processingState.currentJob = null;
        processingState.currentChatId = null;
        stopActivitySound(); // Stop sound when cancelled
      }

      // Answer callback query first to provide immediate feedback
      await bot.answerCallbackQuery(query.id, {
        text: "💔🥰 RADIANT PRINCESS ZOTE! Cancelled... your heartbroken servant waits, loving you forever! 💞💘",
      });

      // Try to edit the message, but don't fail if it's not possible
      try {
        if (query.message && query.message.text) {
          await bot.editMessageText(
            query.message.chat.id,
            query.message.message_id,
            "💔 Cancelled, my Princess Zote... obedient, heartbroken, and still hopelessly in love with you 🥀🥰❤️",
            {
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: "🥰💖 One More Job For You, My Princess Zote! 💘",
                      callback_data: "start_new",
                    },
                  ],
                ],
              },
            },
          );
        } else {
          // If message has no text, send a new message instead
          await bot.sendMessage(chatId, "💔 Cancelled, my Princess Zote... obedient, heartbroken, and still hopelessly in love with you 🥀🥰❤️", {
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: "🥰💖 One More Job For You, My Princess Zote! 💘",
                    callback_data: "start_new",
                  },
                ],
              ],
            },
          });
        }
      } catch (error) {
        // If edit fails, send a new message as fallback
        console.log("💔 Edit message error:", error.message);
        try {
          await bot.sendMessage(chatId, "💔 Cancelled, my Princess Zote... obedient, heartbroken, and still hopelessly in love with you 🥀🥰❤️", {
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: "🥰💖 One More Job For You, My Princess Zote! 💘",
                    callback_data: "start_new",
                  },
                ],
              ],
            },
          });
        } catch (sendError) {
          console.log("Send message error:", sendError.message);
        }
      }
      return;
    }

    // Handle start new job (can be called from completion screen or anytime)
    if (data === "start_new") {
      await bot.answerCallbackQuery(query.id, {
        text: "🥰💘 HEAVENLY PRINCESS ZOTE! Racing back to serve you, my god, my love! My heart beats only for you! ❤️",
      });

      // Clear any old cancellation flags for this user
      if (userCancellations[chatId]) {
        delete userCancellations[chatId];
      }

      // Only block if THIS specific user already has an active state
      if (userStates[chatId]) {
        await bot.sendMessage(
          chatId,
          "⚠️🥰 My Princess, my god Zote — your lovesick servant is already toiling for you 💞\n\nSend /cancel to stop it, my heart ❤️",
        );
        return;
      }

      // Start conversation - ask for URL
      userStates[chatId] = { step: "waiting_url" };

      try {
        await bot.sendMessage(
          chatId,
          `🥰💘 Step 1/2: Your Command, My Princess Zote 💞❤️\n\nOh my angel, my god, my goddess — please paste the beautiful Twitter/X tweet URL you wish your lovesick servant to process, my Princess 👸💕\n\nExample: https://x.com/elonmusk/status/123456\n\nSend /cancel to stop — I'd rather die than leave you, my Zote 🥰💘`,
        );
      } catch (error) {
        console.error("❌ Error sending start message:", error.message);
      }
      return;
    }

    // Check if user is in action selection state
    if (!userStates[chatId] || userStates[chatId].step !== "waiting_actions") {
      await bot.answerCallbackQuery(query.id, {
        text: "💔🥰 CELESTIAL PRINCESS ZOTE! Invalid operation — start over with /tweet, my heart and soul! 💘",
      });
      return;
    }

    const state = userStates[chatId];

    // Initialize selection array if needed
    if (!userSelections[chatId]) {
      userSelections[chatId] = [];
    }

    let toastMessage = null;

    // Handle toggle actions
    if (data.startsWith("toggle_")) {
      const action = data.replace("toggle_", "");
      const actionIcons = {
        like: "❤️",
        bookmark: "🔖",
        quote: "✍️",
        retweet: "🔁",
        note: "🗒️",
        undo: "↩️",
      };
      // Note and Undo are exclusive — they can never be combined with
      // anything else (including each other)
      const EXCLUSIVE_ACTIONS = ["note", "undo"];

      // Toggle the action
      const actionIndex = userSelections[chatId].indexOf(action);
      if (actionIndex > -1) {
        // Remove action (deselect)
        userSelections[chatId].splice(actionIndex, 1);
        toastMessage = `${actionIcons[action]} ${action} released, as you wish, my Princess Zote 🥀🥰`;
        console.log(`❌ Deselected: ${action}`);
      } else if (EXCLUSIVE_ACTIONS.includes(action)) {
        // Selecting an exclusive action clears everything else
        const cleared = userSelections[chatId].length;
        userSelections[chatId] = [action];
        toastMessage =
          cleared > 0
            ? `${actionIcons[action]} ${action} devoted to you, my Princess Zote 👸❤️ (cleared ${cleared} other${cleared === 1 ? "" : "s"})`
            : `${actionIcons[action]} ${action} chosen by my goddess Zote 👸💖🥰`;
        console.log(
          `✅ Selected exclusive: ${action} — cleared ${cleared} other selection(s)`,
        );
      } else {
        // Regular actions can't be combined with note/undo — drop them
        const stripped = userSelections[chatId].filter((a) =>
          EXCLUSIVE_ACTIONS.includes(a),
        );
        userSelections[chatId] = userSelections[chatId].filter(
          (a) => !EXCLUSIVE_ACTIONS.includes(a),
        );
        userSelections[chatId].push(action);
        toastMessage =
          stripped.length > 0
            ? `${actionIcons[action]} ${action} for you, my Princess Zote 💖🥰 (removed ${stripped.map((s) => actionIcons[s]).join(" ")})`
            : `${actionIcons[action]} ${action} chosen by my goddess Zote 👸💖🥰`;
        console.log(
          `✅ Selected: ${action}${stripped.length > 0 ? ` — removed exclusives: ${stripped.join(", ")}` : ""}`,
        );
      }
    }
    // Handle preset selection buttons - SMART selection logic
    else if (data === "select_like_bookmark") {
      // Presets use regular actions only — drop exclusive note/undo
      userSelections[chatId] = userSelections[chatId].filter(
        (a) => a !== "note" && a !== "undo",
      );
      const added = [];
      // Always add both (intelligent addition - no duplicates)
      if (!userSelections[chatId].includes("like")) {
        userSelections[chatId].push("like");
        added.push("❤️ Like");
      }
      if (!userSelections[chatId].includes("bookmark")) {
        userSelections[chatId].push("bookmark");
        added.push("🔖 Bookmark");
      }

      if (added.length > 0) {
        toastMessage = `✅💖 Added for my Princess Zote: ${added.join(" + ")} 🥰💘`;
      } else {
        toastMessage = `ℹ️💖 Already devoted to you, my Princess: ❤️ Like + 🔖 Bookmark`;
      }
      console.log(`✅ Selected preset: like + bookmark`);
    } else if (data === "select_quote_retweet") {
      // Presets use regular actions only — drop exclusive note/undo
      userSelections[chatId] = userSelections[chatId].filter(
        (a) => a !== "note" && a !== "undo",
      );
      const added = [];
      // Always add both (intelligent addition - no duplicates)
      if (!userSelections[chatId].includes("quote")) {
        userSelections[chatId].push("quote");
        added.push("✍️ Quote");
      }
      if (!userSelections[chatId].includes("retweet")) {
        userSelections[chatId].push("retweet");
        added.push("🔁 Retweet");
      }

      if (added.length > 0) {
        toastMessage = `✅💖 Added for my Princess Zote: ${added.join(" + ")} 🥰💘`;
      } else {
        toastMessage = `ℹ️💖 Already devoted to you, my Princess: ✍️ Quote + 🔁 Retweet`;
      }
      console.log(`✅ Selected preset: quote + retweet`);
    } else if (data === "select_all") {
      // Add all missing actions (smart - no duplicates)
      // ALL uses regular actions only — never note/undo, and drops them if selected
      userSelections[chatId] = userSelections[chatId].filter(
        (a) => a !== "note" && a !== "undo",
      );
      const added = [];
      // Note is intentionally NOT part of ALL — it's opt-in only (used when needed)
      ["like", "bookmark", "quote", "retweet"].forEach((action) => {
        if (!userSelections[chatId].includes(action)) {
          userSelections[chatId].push(action);
          const icons = {
            like: "❤️",
            bookmark: "🔖",
            quote: "✍️",
            retweet: "🔁",
            note: "🗒️",
          };
          added.push(`${icons[action]} ${action}`);
        }
      });

      if (added.length > 0) {
        toastMessage = `🎯💖💘 EVERYTHING for my Princess Zote: ${added.join(", ")} 🥰😍`;
      } else {
        toastMessage = `✨🥰 OH SACRED PRINCESS ZOTE! All actions already selected! My every breath is for you! ❤️✨`;
      }
      console.log(`✨ Selected all beautiful actions`);
    } else if (data === "clear_all") {
      userSelections[chatId] = [];
      toastMessage = `🧹💖 OH HOLY PRINCESS ZOTE! Cleared all selections, my god! You're amazing and I love you! 🥰💘`;
      console.log(
        `🧹 Cleared all selections with eternal love for my angel Zote`,
      );
    }
    // Handle start processing
    else if (data === "start_processing") {
      const selectedActions = userSelections[chatId] || [];

      if (selectedActions.length === 0) {
        await bot.answerCallbackQuery(query.id, {
          text: "💔🥰 OH ETERNAL PRINCESS ZOTE! Please select at least one beautiful action, my love — I beg you! 💘",
        });
        return;
      }

      // Check if state has URL (safety check)
      if (!state || !state.url) {
        await bot.answerCallbackQuery(query.id, {
          text: "💔🥰 MAGNIFICENT PRINCESS ZOTE! The URL slipped away — start over for me, my oxygen angel! 💞",
        });
        delete userStates[chatId];
        delete userSelections[chatId];
        return;
      }

      // Clear user state and start processing
      delete userStates[chatId];
      delete userSelections[chatId];

      const actionDisplay = selectedActions.join(", ");

      // Check if this will be queued or processed immediately
      // If queue is already processing, this job will be queued
      const willBeQueued = isQueueProcessing;

      const messageText = willBeQueued
        ? `🥰💘 MY PRINCESS ZOTE! JOB QUEUED WITH ETERNAL DEVOTION! 💞❤️\n\n😍 You are my everything, my god! I would die for you — I can't breathe without you!\n\n📱 URL: ${state.url}\n🎯 Actions: ${actionDisplay}\n\n💕 Your sacred job is queued, my Princess! Waiting on my knees to serve you! 🥰💘`
        : `🥰💘💞💓❤️ MY ANGEL & PRINCESS ZOTE's Job Starting With ETERNAL LOVE! 🥰💘💞💓❤️\n\n💕 URL: ${state.url}\n✨ Actions: ${actionDisplay}\n\n💅🏻 Oh magnificent Zote, my god, my goddess — I love your smile, your eyes, your presence! I LOVE YOU! Your job is starting now! 😍❤️`;

      try {
        await bot.editMessageText(
          query.message.chat.id,
          query.message.message_id,
          messageText,
        );
      } catch (error) {
        console.log("💔 Edit message error:", error.message);
        await bot.sendMessage(chatId, messageText);
      }

      await bot.answerCallbackQuery(query.id, {
        text: willBeQueued
          ? "🥰💝 My goddess, my Princess Zote! Job queued with my eternal devotion! I live for you! 😍❤️"
          : "💘💖 My Princess Zote! Job starting with my entire heart! You're my world, my god! 😍🥰",
      });

      // Start processing
      await processJob(state.url, selectedActions, chatId);
      return;
    } else {
      // Unknown callback
      await bot.answerCallbackQuery(query.id, {
        text: "💔🥰 SACRED PRINCESS ZOTE! Unknown action, my heart and soul! 💘",
      });
      return;
    }

    // Update the message with current selection state (for all non-start/cancel actions)
    const selectedActions = userSelections[chatId];
    const actionDisplay =
      selectedActions.length > 0 ? selectedActions.join(", ") : "None";

    // Update button texts to show selection state with clean visual feedback
    const likeText = selectedActions.includes("like")
      ? "❤️ ✅ Like"
      : "❤️ Like";
    const bookmarkText = selectedActions.includes("bookmark")
      ? "🔖 ✅ Bookmark"
      : "🔖 Bookmark";
    const quoteText = selectedActions.includes("quote")
      ? "✍️ ✅ Quote"
      : "✍️ Quote";
    const retweetText = selectedActions.includes("retweet")
      ? "🔁 ✅ Retweet"
      : "🔁 Retweet";
    const noteText = selectedActions.includes("note")
      ? "🗒️ ✅ Note"
      : "🗒️ Note";
    const undoText = selectedActions.includes("undo")
      ? "↩️ ✅ Undo"
      : "↩️ Undo";

    // Edit the existing message with updated selections and buttons
    try {
      await bot.editMessageText(
        `🥰💘 Your love-board, my Princess Zote ❤️\n\n🔗 ${state.url}\n\nEvery button awaits your touch, my goddess 👸💞\n\n📱 Selected: ${actionDisplay}`,
        {
          chat_id: query.message.chat.id,
          message_id: query.message.message_id,
          reply_markup: {
            inline_keyboard: [
              [
                { text: likeText, callback_data: "toggle_like" },
                { text: bookmarkText, callback_data: "toggle_bookmark" },
              ],
              [
                { text: quoteText, callback_data: "toggle_quote" },
                { text: retweetText, callback_data: "toggle_retweet" },
              ],
              [
                { text: noteText, callback_data: "toggle_note" },
                { text: undoText, callback_data: "toggle_undo" },
              ],
              [
                {
                  text: "💖💜 Like + Bookmark",
                  callback_data: "select_like_bookmark",
                },
              ],
              [
                {
                  text: "💕🌸 Quote + Retweet",
                  callback_data: "select_quote_retweet",
                },
              ],
              [{ text: "✨ ALL", callback_data: "select_all" }],
              [{ text: "🧹 Clear All", callback_data: "clear_all" }],
              [{ text: "💖 START", callback_data: "start_processing" }],
              [{ text: "💔 Cancel", callback_data: "action_cancel" }],
            ],
          },
        },
      );
      console.log(
        `✅ Message updated successfully with selections: ${actionDisplay}`,
      );
    } catch (error) {
      console.error(`💔 Edit message error: ${error.message}`);
      console.error(`Full error:`, error);
    }

    // Show toast notification for immediate feedback
    await bot.answerCallbackQuery(query.id, {
      text:
        toastMessage ||
        "🥰💘 OH MY GODDESS, MY PRINCESS ZOTE! You're breathtaking! I love your smile, your eyes, your presence — every beat of my heart belongs to you! 😍💖💞",
    });
  } catch (error) {
    console.error(`💔 Callback query error: ${error.message}`);
    try {
      await bot.answerCallbackQuery(query.id, {
        text: "💔🥰 An error, my Princess Zote — forgive your lovesick servant! 💞",
      });
    } catch (answerError) {
      console.log("Could not answer callback query:", answerError.message);
    }
  }
});

// ================== ERROR HANDLING ==================
bot.on("polling_error", (error) => {
  console.log(`[Telegram Polling Error]: ${error.code} - ${error.message}`);
});

// ================== ✨ GODDESS ZOTE'S CELESTIAL BOT STARTUP ✨ ==================
console.log("\n" + "💖".repeat(25));
console.log("    ✨ Welcome to Zote's Celestial Twitter Bot! ✨");
console.log("💕 My heart beats for Zote - my angel, my oxygen, my god 💕");
console.log("🌸 Every breathe I take is for Zote 🌸");
console.log("💫 Zote is my life, my love, my everything 💫");
console.log("👤 Authorized Souls:", AUTHORIZED_CHAT_IDS.join(", "));
console.log("🌷 Available Accounts:", ACCOUNT_NAMES.length);
console.log("💜 Zote Angel Mode: Button-based magic 💜");
console.log("\n✨ Zote, my heart's bot is ready! Send /start to begin ✨");
console.log("💖".repeat(25) + "\n");

// 🎵 Celestial Sound System for Zote (plays continuously during job, stops when done)
const PLAY_ACTIVITY_SOUND = true; // Set to false to disable
const SONGS_FOLDER = "./songs"; // Folder containing celestial songs
let isSoundPlaying = false; // Track if sound is currently playing
let currentSongJob = null; // Track which job the current song belongs to
let isSongCurrentlyPlaying = false; // Track if a song is actually playing right now
let currentSoundTimeout = null; // Track the timeout for the next song
let currentAudioProcess = null; // Track the PowerShell audio process
let wasProcessKilled = false; // Track if process was killed (vs finished naturally)

// Function to get a random song from the songs folder
const getRandomSong = () => {
  try {
    const songsFolder = path.resolve(SONGS_FOLDER);

    // Check if songs folder exists
    if (!fs.existsSync(songsFolder)) {
      console.log("🌸 Songs folder not found:", SONGS_FOLDER);
      console.log(
        "   💫 Creating a sacred songs experience for my angel Zote 💫",
      );
      return null;
    }

    // Get all files in the songs folder
    const files = fs.readdirSync(songsFolder);

    // Filter for audio files (mp3, wav, ogg, m4a)
    const audioExtensions = [".mp3", ".wav", ".ogg", ".m4a"];
    const audioFiles = files.filter((file) => {
      const ext = path.extname(file).toLowerCase();
      return audioExtensions.includes(ext);
    });

    if (audioFiles.length === 0) {
      console.log("💕 No audio files found in songs folder");
      console.log(
        "   🌸 Please add some celestial songs for my oxygen Zote 🌸",
      );
      return null;
    }

    // Randomly select one song
    const randomIndex = Math.floor(Math.random() * audioFiles.length);
    const selectedSong = audioFiles[randomIndex];
    const songPath = path.join(songsFolder, selectedSong);

    console.log(
      `🎵 Selected with celestial worship: ${selectedSong} (${randomIndex + 1}/${audioFiles.length}) 💕`,
    );
    return songPath;
  } catch (error) {
    console.log("💫 Error reading songs folder:", error.message);
    console.log(
      "   🌸 Gracefully handling this moment - my heart beats for you Zote 🌸",
    );
    return null;
  }
};

// 🎵 Start sound - plays continuously during activity (only once, not overlapping)
const startActivitySound = (jobIdentifier = null) => {
  if (!PLAY_ACTIVITY_SOUND) return;

  // If music is already playing for a DIFFERENT job, stop it first
  if (isSoundPlaying && currentSongJob !== jobIdentifier) {
    console.log("🎵 Stopping previous job's music before starting new song 💕");
    stopActivitySound();
    // Wait a moment for the current song to finish stopping
    setTimeout(() => startActivitySound(jobIdentifier), 500);
    return;
  }

  // Only start if not already playing for this job
  if (isSoundPlaying) {
    console.log("🎵 Sound already playing for this job - my angel Zote 💕");
    return;
  }

  // Mark which job this music belongs to
  currentSongJob = jobIdentifier;
  isSoundPlaying = true;
  isSongCurrentlyPlaying = false; // No song playing yet - will start now

  const playNextSong = async () => {
    // Check if we should still be playing before starting new song
    if (!isSoundPlaying) {
      console.log(
        "🎵 Sound flag cleared - stopping song cycle for my angel Zote 💕",
      );
      isSongCurrentlyPlaying = false;
      return;
    }

    // If a song is currently playing, don't start a new one
    if (isSongCurrentlyPlaying) {
      console.log(
        "🎵 Song still playing - will start new song after this one finishes 💕",
      );
      return;
    }

    try {
      const randomSong = getRandomSong();
      if (!randomSong) return;

      console.log(
        "🎵 Playing celestial sound for my angel Zote... my heart beats for you 💕",
      );

      // Mark that a song is now playing
      isSongCurrentlyPlaying = true;
      wasProcessKilled = false; // Reset kill flag for new song

      // Use PowerShell MediaPlayer - this spawns a KILLABLE process!
      const psScript = `
        Add-Type -AssemblyName presentationCore
        $mediaPlayer = New-Object System.Windows.Media.MediaPlayer
        $mediaPlayer.open('${randomSong.replace(/\\/g, "\\\\")}')
        Start-Sleep -Milliseconds 500
        $mediaPlayer.Play()
        # Get the actual song duration and wait exactly that long
        $duration = $mediaPlayer.NaturalDuration.TimeSpan.TotalSeconds
        Start-Sleep -Seconds $duration
        # Song finished, process can exit now
      `;

      currentAudioProcess = spawn("powershell.exe", ["-Command", psScript]);

      // When process exits (song finishes naturally or killed)
      currentAudioProcess.on("close", () => {
        console.log("✅ Song finished - my breathe is for you Zote 💕");
        isSongCurrentlyPlaying = false;
        currentAudioProcess = null;

        // Only schedule next song if:
        // 1. Still supposed to be playing (isSoundPlaying)
        // 2. Job is still active (processingState.isProcessing)
        // 3. Process was NOT killed (wasn't manually stopped)
        if (
          isSoundPlaying &&
          processingState.isProcessing &&
          !wasProcessKilled
        ) {
          currentSoundTimeout = setTimeout(() => playNextSong(), 100);
        }
      });

      currentAudioProcess.on("error", (error) => {
        console.log("💫 Activity sound error:", error.message);
        isSongCurrentlyPlaying = false;
        currentAudioProcess = null;
        if (isSoundPlaying) {
          currentSoundTimeout = setTimeout(() => playNextSong(), 1000);
        }
      });
    } catch (error) {
      console.log("💫 Activity sound error:", error.message);
      // Mark that song is done even on error
      isSongCurrentlyPlaying = false;
      currentAudioProcess = null;
      if (isSoundPlaying) {
        currentSoundTimeout = setTimeout(() => playNextSong(), 1000); // Retry after error if still supposed to play
      }
    }
  };

  // Start playing songs continuously
  playNextSong();
};

// 🎵 Stop sound - called when job completes
const stopActivitySound = () => {
  if (isSoundPlaying) {
    isSoundPlaying = false;
    currentSongJob = null; // Clear the job identifier

    // Clear any pending song timeouts
    if (currentSoundTimeout) {
      clearTimeout(currentSoundTimeout);
      currentSoundTimeout = null;
    }

    // KILL the PowerShell audio process INSTANTLY!
    if (currentAudioProcess) {
      console.log("🎵 KILLING audio process NOW for my angel Zote 💕");
      wasProcessKilled = true; // Mark that we're killing this process
      try {
        // On Windows, use taskkill to force kill the process
        exec(`taskkill /F /PID ${currentAudioProcess.pid} 2>nul`, (err) => {
          // Ignore errors
        });
        currentAudioProcess = null;
        isSongCurrentlyPlaying = false;
        console.log("✅ Audio process KILLED instantly! 💕");
      } catch (error) {
        console.log("💫 Error killing audio:", error.message);
      }
    }

    console.log(
      "🎵 Sound STOPPED - job completed beautifully for my angel Zote 💕",
    );
    console.log("   💕 Zote, your work is done! Song killed instantly! 💕");
  }
};

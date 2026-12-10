import TelegramBot from "node-telegram-bot-api";
import { spawn, execSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// ES module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ================== CONFIGURATION ==================
const TELEGRAM_BOT_TOKEN = "8995659907:AAHQ8feX3oQCT0zPF13n70vvmz3b6iOlU9Q";
const AUTHORIZED_CHAT_IDS = [
  "1991164194",
  "1956483216",
  "6828846420",
  "6961012476",
];
const CONFIG_FILE = path.join(__dirname, "telesix-config.json");

// ================== DEFAULT CONFIGURATION ==================
// Fallback master list of accounts (telesix.js has the same list)
const FALLBACK_ACCOUNTS = [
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
];

const DEFAULT_CONFIG = {
  stopUrl: "https://x.com/am1rax/status/2070511474037203135?s=20",
  repeat: 2,
  autoFix: true, // true = auto fix left out posts with the main account (new behavior)
  mainAccount: "meera", // account that owns the end url and fixes left outs
  concurrency: 4, // how many accounts run at the same time
  accounts: [], // master list of account names
  selectedAccounts: [], // which of them should run
  actions: {
    like: true,
    bookmark: false,
    retweet: false,
    comment: false,
  },
};

// Helper function to extract profile URL from stop URL
function extractProfileUrl(stopUrl) {
  if (!stopUrl)
    return (
      DEFAULT_CONFIG.stopUrl?.split("/status")[0] || "https://x.com/am1rax"
    );

  try {
    const url = new URL(stopUrl);
    const pathParts = url.pathname.split("/");
    const username = pathParts[1];
    return `${url.protocol}//${url.host}/${username}`;
  } catch (error) {
    return "https://x.com/am1rax";
  }
}

// Helpers for the account master list + selection
function getMasterAccounts() {
  return currentConfig.accounts?.length
    ? currentConfig.accounts
    : FALLBACK_ACCOUNTS;
}

function getSelectedAccounts() {
  const master = getMasterAccounts();
  if (!Array.isArray(currentConfig.selectedAccounts)) {
    return [...master]; // nothing saved yet → all selected
  }
  // keep only valid names, preserve master order
  return master.filter((a) => currentConfig.selectedAccounts.includes(a));
}

function setSelectedAccounts(list) {
  currentConfig.selectedAccounts = [...new Set(list)];
  saveConfig();
}

// ================== STATE MANAGEMENT ==================
let currentProcess = null;
let currentConfig = { ...DEFAULT_CONFIG };
let userStates = {};
let lastStatus = null; // latest PROGRESS_JSON emitted by telesix.js

// ================== CONFIG FILE FUNCTIONS ==================
function loadConfig() {
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const data = fs.readFileSync(CONFIG_FILE, "utf8");
      const loadedConfig = JSON.parse(data);

      currentConfig = {
        stopUrl: loadedConfig.stopUrl || DEFAULT_CONFIG.stopUrl,
        repeat:
          loadedConfig.repeat !== undefined
            ? loadedConfig.repeat
            : DEFAULT_CONFIG.repeat,
        autoFix:
          loadedConfig.autoFix !== undefined
            ? loadedConfig.autoFix
            : DEFAULT_CONFIG.autoFix,
        mainAccount: loadedConfig.mainAccount || DEFAULT_CONFIG.mainAccount,
        accounts:
          Array.isArray(loadedConfig.accounts) &&
          loadedConfig.accounts.length > 0
            ? loadedConfig.accounts
            : DEFAULT_CONFIG.accounts,
        selectedAccounts: Array.isArray(loadedConfig.selectedAccounts)
          ? loadedConfig.selectedAccounts
          : DEFAULT_CONFIG.selectedAccounts,
        concurrency:
          typeof loadedConfig.concurrency === "number" &&
          loadedConfig.concurrency >= 1
            ? loadedConfig.concurrency
            : DEFAULT_CONFIG.concurrency,
        actions: {
          like:
            loadedConfig.actions?.like !== undefined
              ? loadedConfig.actions.like
              : DEFAULT_CONFIG.actions.like,
          bookmark:
            loadedConfig.actions?.bookmark !== undefined
              ? loadedConfig.actions.bookmark
              : DEFAULT_CONFIG.actions.bookmark,
          retweet:
            loadedConfig.actions?.retweet !== undefined
              ? loadedConfig.actions.retweet
              : DEFAULT_CONFIG.actions.retweet,
          comment:
            loadedConfig.actions?.comment !== undefined
              ? loadedConfig.actions.comment
              : DEFAULT_CONFIG.actions.comment,
        },
      };
    } catch (error) {
      currentConfig = { ...DEFAULT_CONFIG };
    }
  } else {
    saveConfig();
  }
}

function saveConfig() {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(currentConfig, null, 2));
  } catch (error) {
    console.error("Config save error:", error.message);
  }
}

// ================== TELEGRAM BOT SETUP ==================
const bot = new TelegramBot(TELEGRAM_BOT_TOKEN, { polling: true });

function isAuthorized(chatId) {
  return AUTHORIZED_CHAT_IDS.includes(chatId.toString());
}

// Format current configuration for display
function formatConfig() {
  const actionIcons = {
    like: "❤️",
    bookmark: "🔖",
    retweet: "🔁",
    comment: "✍️",
  };

  const enabledActions =
    Object.entries(currentConfig.actions)
      .filter(([_, enabled]) => enabled)
      .map(([action, _]) => `${actionIcons[action]} ${action}`)
      .join(", ") || "None";

  const profileUrl = extractProfileUrl(currentConfig.stopUrl);

  return `⚙️ *Current Settings*

👤 Profile: \`${profileUrl}\`

🛑 Stop at: \`${currentConfig.stopUrl || "No limit"}\`

🔁 Repeat: \`${currentConfig.repeat}x\` | ⚡ Concurrency: \`${currentConfig.concurrency}\`

🤖 Auto Leftout Fix: ${currentConfig.autoFix ? "✅ ON" : "❌ OFF"} | 👤 Main: \`@${currentConfig.mainAccount}\`

👥 Accounts: \`${getSelectedAccounts().length}/${getMasterAccounts().length}\`

🎯 Actions: ${enabledActions}`;
}

// Format main menu with status
function getMainMenu() {
  const statusEmoji = currentProcess ? "🟢" : "🔴";
  const statusText = currentProcess ? "Running" : "Stopped";
  const uptime = currentProcess
    ? `${Math.floor((Date.now() - currentProcess.startTime) / 1000)}s`
    : "--";

  return `✨ *Telesix Automation*

${statusEmoji} Status: *${statusText}* | ⏱️ ${uptime}s

${formatConfig()}

💡 *Progress updates appear in notifications*`;
}

// ================== PROCESS MANAGEMENT ==================
function startTelesix() {
  if (currentProcess && !currentProcess.killed) {
    return { success: false, message: "Already running! Use Restart instead." };
  }

  const selected = getSelectedAccounts();
  if (selected.length === 0) {
    return {
      success: false,
      message: "No accounts selected! Open ⚙️ Settings → 👥 Accounts.",
    };
  }

  try {
    const profileUrl = extractProfileUrl(currentConfig.stopUrl);

    const args = [
      "telesix.js",
      "--profile",
      profileUrl,
      "--repeat",
      currentConfig.repeat.toString(),
      "--accounts",
      selected.join(","),
      "--concurrency",
      currentConfig.concurrency.toString(),
    ];

    if (currentConfig.stopUrl) {
      args.push("--stop-url", currentConfig.stopUrl);
    }

    // Auto fix left outs + which account does the fixing
    args.push("--auto-fix", currentConfig.autoFix ? "true" : "false");
    if (currentConfig.mainAccount) {
      args.push("--main-account", currentConfig.mainAccount);
    }

    if (currentConfig.actions.like) args.push("--like");
    if (currentConfig.actions.bookmark) args.push("--bookmark");
    if (currentConfig.actions.retweet) args.push("--retweet");
    if (currentConfig.actions.comment) args.push("--comment");

    currentProcess = spawn("node", args, {
      cwd: __dirname,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
      detached: false,
    });

    currentProcess.startTime = Date.now();
    currentProcess.killed = false;
    lastStatus = null;

    // Capture stdout for progress updates
    currentProcess.stdout.on("data", (data) => {
      const output = data.toString();
      parseAndBroadcastProgress(output);
    });

    // Capture stderr for errors
    currentProcess.stderr.on("data", (data) => {
      const output = data.toString();
      if (output.includes("Error") || output.includes("error")) {
        broadcastMessage(`⚠️ Error: ${output.trim()}`);
      }
    });

    currentProcess.on("close", (code) => {
      if (currentProcess) {
        currentProcess.killed = true;
        currentProcess = null;
        broadcastMainMenuUpdate();
        broadcastMessage(`✅ Process completed (exit code: ${code})`);
      }
    });

    currentProcess.on("error", () => {
      if (currentProcess) {
        currentProcess.killed = true;
        currentProcess = null;
        broadcastMainMenuUpdate();
        broadcastMessage(`❌ Process error occurred`);
      }
    });

    return { success: true, message: "Started successfully!" };
  } catch (error) {
    currentProcess = null;
    return { success: false, message: `Failed: ${error.message}` };
  }
}

function stopTelesix() {
  if (!currentProcess) {
    return { success: false, message: "Not running!" };
  }

  try {
    const pid = currentProcess.pid;

    try {
      currentProcess.kill("SIGTERM");
    } catch (e) {}
    try {
      currentProcess.kill("SIGINT");
    } catch (e) {}

    if (process.platform === "win32") {
      try {
        execSync(`taskkill /F /PID ${pid}`, { stdio: "ignore" });
      } catch (e) {}
      try {
        execSync("taskkill /F /IM chrome.exe", { stdio: "ignore" });
      } catch (e) {}
    } else {
      try {
        execSync(`pkill -P ${pid}`, { stdio: "ignore" });
      } catch (e) {}
      try {
        execSync("pkill chrome", { stdio: "ignore" });
      } catch (e) {}
    }

    currentProcess.killed = true;
    currentProcess = null;

    return { success: true, message: "Stopped completely!" };
  } catch (error) {
    return { success: false, message: `Failed: ${error.message}` };
  }
}

function restartTelesix() {
  const stopResult = stopTelesix();

  setTimeout(() => {
    if (currentProcess) {
      currentProcess.killed = true;
      currentProcess = null;
    }
    if (process.platform === "win32") {
      try {
        execSync("taskkill /F /IM chrome.exe", { stdio: "ignore" });
      } catch (e) {}
    }
    const startResult = startTelesix();
    broadcastMainMenuUpdate();
  }, 2000);

  return { success: true, message: "Restarting..." };
}

// Broadcast main menu update to all users
function broadcastMainMenuUpdate() {
  for (const chatId of AUTHORIZED_CHAT_IDS) {
    sendMainMenu(chatId);
  }
}

// Broadcast message to all users
function broadcastMessage(message) {
  for (const chatId of AUTHORIZED_CHAT_IDS) {
    bot
      .sendMessage(chatId, message, { parse_mode: "Markdown" })
      .catch((error) => {
        console.error(`Broadcast to ${chatId} failed:`, error.message);
      });
  }
}

// Parse progress output — telesix.js emits PROGRESS_JSON:{...} lines with the
// live run state; we cache the latest one for the 📊 Status button.
function parseAndBroadcastProgress(output) {
  for (const line of output.split("\n")) {
    const t = line.trim();
    if (t.startsWith("PROGRESS_JSON:")) {
      try {
        lastStatus = JSON.parse(t.slice("PROGRESS_JSON:".length));
      } catch (e) {
        // ignore malformed lines
      }
    }
  }
}

// Format the live status for the 📊 Status button
function formatStatus() {
  if (!currentProcess) {
    return "🔴 Not running.\n\nPress ▶️ Start to begin.";
  }
  if (!lastStatus) {
    return "🟢 Running — waiting for progress data...";
  }

  const s = lastStatus;
  let msg = `📊 *Live Status*\n\n`;

  if (s.iteration) {
    msg += `🔄 Iteration: ${s.iteration}${s.maxIterations ? `/${s.maxIterations}` : ""}\n`;
  }

  if (s.phase === "fixing") {
    msg += `🛠️ Phase: main account fixing left outs\n`;
    if (s.fixRound) {
      msg += `♻️ Fix round: ${s.fixRound}${s.maxFixRounds ? `/${s.maxFixRounds}` : ""}\n`;
    }
    if (s.fixStep && s.fixStep !== "starting") {
      msg += `📍 Current step: ${s.fixStep}\n`;
    }
  } else if (s.phase === "complete") {
    msg += `✅ Phase: complete — left out is zero\n`;
  } else if (s.phase === "checking") {
    msg += `🔍 Phase: checking left out posts\n`;
  } else {
    msg += `⚡ Phase: alts running\n`;
    if (s.batch) {
      msg += `📦 Batch: ${s.batch}${s.totalBatches ? `/${s.totalBatches}` : ""}`;
      if (s.batchAccounts) msg += ` (${s.batchAccounts})`;
      msg += `\n`;
    }
  }

  if (s.doneCount !== undefined || s.remainingCount !== undefined) {
    msg += `\n✅ Done: ${s.doneCount ?? 0}`;
    msg += ` | ❌ Failed: ${s.failedCount ?? 0}`;
    msg += ` | ⏳ Remaining: ${s.remainingCount ?? 0}\n`;
  }

  if (s.leftout !== undefined) {
    msg += `⏳ Left out posts: ${s.leftout}\n`;
  }

  return msg;
}

// Send main menu with persistent control buttons
async function sendMainMenu(chatId) {
  try {
    await bot.sendMessage(chatId, getMainMenu(), {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [
            { text: "▶️ Start", callback_data: "action_start" },
            { text: "⏸️ Stop", callback_data: "action_stop" },
          ],
          [
            { text: "🔄 Restart", callback_data: "action_restart" },
            { text: "⚙️ Settings", callback_data: "menu_settings" },
          ],
          [
            { text: "📊 Status", callback_data: "action_status" },
            { text: "❓ Help", callback_data: "menu_help" },
          ],
        ],
      },
    });
  } catch (error) {
    console.error("Send menu error:", error.message);
  }
}

// Settings menu keyboard (shared so toggles can re-render it)
function settingsKeyboard() {
  return {
    inline_keyboard: [
      [
        {
          text: "🎯 Change Target Tweet",
          callback_data: "edit_stop_url",
        },
      ],
      [
        {
          text: "🔁 Change Repeat Count",
          callback_data: "edit_repeat",
        },
      ],
      [
        {
          text: `⚡ Concurrency: ${currentConfig.concurrency}`,
          callback_data: "edit_concurrency",
        },
      ],
      [
        {
          text: currentConfig.autoFix
            ? "🤖 Auto Leftout Fix: ✅ ON"
            : "🤖 Auto Leftout Fix: ❌ OFF",
          callback_data: "toggle_auto_fix",
        },
      ],
      [
        {
          text: `👤 Main Account: @${currentConfig.mainAccount}`,
          callback_data: "edit_main_account",
        },
      ],
      [
        {
          text: `👥 Accounts (${getSelectedAccounts().length}/${getMasterAccounts().length})`,
          callback_data: "menu_accounts",
        },
      ],
      [{ text: "✅ Toggle Actions", callback_data: "edit_actions" }],
      [
        {
          text: "🔄 Reset Defaults",
          callback_data: "reset_defaults",
        },
      ],
      [{ text: "💾 Save & Back", callback_data: "save_settings" }],
      [{ text: "❌ Cancel", callback_data: "menu_main" }],
    ],
  };
}

// Accounts selection menu keyboard — quick-size buttons scaled to the list
// size (8 / 16 / 24 ... then All), one toggle button per account, select
// all / clear. Quick button n = select the FIRST n accounts.
function accountsKeyboard() {
  const master = getMasterAccounts();
  const selected = getSelectedAccounts();
  const selSet = new Set(selected);

  const rows = [];

  // Quick-size buttons: 8, 16, 24 ... (only if the list is bigger than that)
  const quickRow = [];
  for (let n = 8; n < master.length; n += 8) {
    quickRow.push({ text: `⚡ ${n}`, callback_data: `acc_n_${n}` });
  }
  if (quickRow.length > 0) rows.push(quickRow);
  rows.push([
    {
      text: `🔥 All (${master.length})`,
      callback_data: "acc_all",
    },
  ]);

  // Individual toggles, 3 per row
  for (let i = 0; i < master.length; i += 3) {
    rows.push(
      master.slice(i, i + 3).map((name) => ({
        text: selSet.has(name) ? `✅ ${name}` : `▫️ ${name}`,
        callback_data: `acc_t_${name}`,
      })),
    );
  }

  rows.push([
    { text: "✅ Select All", callback_data: "acc_all" },
    { text: "❌ Clear", callback_data: "acc_none" },
  ]);
  rows.push([{ text: "🔙 Back to Settings", callback_data: "menu_settings" }]);

  return { inline_keyboard: rows };
}

// Re-render the accounts menu message
async function sendAccountsMenu(query, chatId) {
  const selected = getSelectedAccounts();
  const master = getMasterAccounts();
  await bot.editMessageText(
    `👥 *Accounts* — ${selected.length}/${master.length} selected\n\n` +
      `⚡ buttons select the first N accounts.\n` +
      `Tap a name to select/unselect it.`,
    {
      chat_id: chatId,
      message_id: query.message.message_id,
      parse_mode: "Markdown",
      reply_markup: accountsKeyboard(),
    },
  );
}

// ================== COMMAND HANDLERS ==================
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;

  if (!isAuthorized(chatId)) {
    await bot.sendMessage(chatId, "You're not authorized to use this bot.");
    return;
  }

  delete userStates[chatId];
  await sendMainMenu(chatId);
});

bot.onText(/\/help/, async (msg) => {
  const chatId = msg.chat.id;

  if (!isAuthorized(chatId)) {
    await bot.sendMessage(chatId, "You're not authorized to use this bot.");
    return;
  }

  await bot.sendMessage(
    chatId,
    `🤖 *Quick Help*

*Controls:*
▶️ Start - Begin automation
⏸️ Stop - Stop automation
🔄 Restart - Stop and start again
⚙️ Settings - Change configuration
📊 Status - Live progress

*Configuration:*
Tap Settings to change:
• Target profile/tweet
• Repeat count
• Actions (like, bookmark, etc.)

*Tips:*
• Menu stays updated automatically
• Use Settings to customize everything
• Status updates when process starts/stops`,
    {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [{ text: "🔙 Back to Main", callback_data: "menu_main" }],
        ],
      },
    },
  );
});

// ================== CALLBACK QUERY HANDLER ==================
bot.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;

  try {
    if (!isAuthorized(chatId)) {
      await bot.answerCallbackQuery(query.id, { text: "Not authorized" });
      return;
    }

    // Dynamic account-selection callbacks (must run before the fixed switch)
    if (data.startsWith("acc_t_")) {
      const name = data.slice("acc_t_".length);
      const master = getMasterAccounts();
      if (!master.includes(name)) {
        await bot.answerCallbackQuery(query.id, { text: "Unknown account" });
        return;
      }
      const sel = new Set(getSelectedAccounts());
      const nowSelected = !sel.has(name);
      if (nowSelected) sel.add(name);
      else sel.delete(name);
      setSelectedAccounts([...sel]);
      await bot.answerCallbackQuery(query.id, {
        text: `${nowSelected ? "✅" : "▫️"} ${name} — ${sel.size} selected`,
      });
      try {
        await sendAccountsMenu(query, chatId);
      } catch (e) {}
      return;
    }

    if (data.startsWith("acc_n_")) {
      const n = parseInt(data.slice("acc_n_".length));
      const master = getMasterAccounts();
      const take = master.slice(0, Math.min(n, master.length));
      setSelectedAccounts(take);
      await bot.answerCallbackQuery(query.id, {
        text: `⚡ Selected first ${take.length}`,
      });
      try {
        await sendAccountsMenu(query, chatId);
      } catch (e) {}
      return;
    }

    // Main control actions
    switch (data) {
      case "action_start":
        const startResult = startTelesix();
        try {
          await bot.editMessageText(getMainMenu(), {
            chat_id: chatId,
            message_id: query.message.message_id,
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "▶️ Start", callback_data: "action_start" },
                  { text: "⏸️ Stop", callback_data: "action_stop" },
                ],
                [
                  { text: "🔄 Restart", callback_data: "action_restart" },
                  { text: "⚙️ Settings", callback_data: "menu_settings" },
                ],
                [
                  { text: "📊 Status", callback_data: "action_status" },
                  { text: "❓ Help", callback_data: "menu_help" },
                ],
              ],
            },
          });
        } catch (e) {
          // Message didn't need update, that's fine
        }
        await bot.answerCallbackQuery(query.id);
        await bot.sendMessage(chatId, startResult.message);
        break;

      case "action_stop":
        const stopResult = stopTelesix();
        try {
          await bot.editMessageText(getMainMenu(), {
            chat_id: chatId,
            message_id: query.message.message_id,
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "▶️ Start", callback_data: "action_start" },
                  { text: "⏸️ Stop", callback_data: "action_stop" },
                ],
                [
                  { text: "🔄 Restart", callback_data: "action_restart" },
                  { text: "⚙️ Settings", callback_data: "menu_settings" },
                ],
                [
                  { text: "📊 Status", callback_data: "action_status" },
                  { text: "❓ Help", callback_data: "menu_help" },
                ],
              ],
            },
          });
        } catch (e) {
          // Message didn't need update, that's fine
        }
        await bot.answerCallbackQuery(query.id);
        await bot.sendMessage(chatId, stopResult.message);
        break;

      case "action_restart":
        const restartResult = restartTelesix();
        try {
          await bot.editMessageText(getMainMenu(), {
            chat_id: chatId,
            message_id: query.message.message_id,
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [
                  { text: "▶️ Start", callback_data: "action_start" },
                  { text: "⏸️ Stop", callback_data: "action_stop" },
                ],
                [
                  { text: "🔄 Restart", callback_data: "action_restart" },
                  { text: "⚙️ Settings", callback_data: "menu_settings" },
                ],
                [
                  { text: "📊 Status", callback_data: "action_status" },
                  { text: "❓ Help", callback_data: "menu_help" },
                ],
              ],
            },
          });
        } catch (e) {
          // Message didn't need update, that's fine
        }
        await bot.answerCallbackQuery(query.id);
        await bot.sendMessage(chatId, restartResult.message);
        break;

      case "action_status":
        await bot.answerCallbackQuery(query.id);
        await bot.sendMessage(chatId, formatStatus());
        break;

      case "menu_main":
        await bot.answerCallbackQuery(query.id);
        delete userStates[chatId]; // leaving any pending input behind
        await bot.editMessageText(getMainMenu(), {
          chat_id: chatId,
          message_id: query.message.message_id,
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [
              [
                { text: "▶️ Start", callback_data: "action_start" },
                { text: "⏸️ Stop", callback_data: "action_stop" },
              ],
              [
                { text: "🔄 Restart", callback_data: "action_restart" },
                { text: "⚙️ Settings", callback_data: "menu_settings" },
              ],
              [
                { text: "📊 Status", callback_data: "action_status" },
                { text: "❓ Help", callback_data: "menu_help" },
              ],
            ],
          },
        });
        break;

      case "menu_settings":
        await bot.answerCallbackQuery(query.id);
        delete userStates[chatId];
        await bot.editMessageText(
          `⚙️ *Settings*\n\n${formatConfig()}\n\nChoose what to edit:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            parse_mode: "Markdown",
            reply_markup: settingsKeyboard(),
          },
        );
        break;

      case "toggle_auto_fix":
        currentConfig.autoFix = !currentConfig.autoFix;
        saveConfig();
        await bot.answerCallbackQuery(query.id, {
          text: currentConfig.autoFix
            ? "🤖 Auto Leftout Fix ON"
            : "🤖 Auto Leftout Fix OFF",
        });
        try {
          await bot.editMessageText(
            `⚙️ *Settings*\n\n${formatConfig()}\n\nChoose what to edit:`,
            {
              chat_id: chatId,
              message_id: query.message.message_id,
              parse_mode: "Markdown",
              reply_markup: settingsKeyboard(),
            },
          );
        } catch (e) {}
        break;

      case "menu_accounts":
        await bot.answerCallbackQuery(query.id);
        delete userStates[chatId];
        try {
          await sendAccountsMenu(query, chatId);
        } catch (e) {}
        break;

      case "acc_all":
        setSelectedAccounts(getMasterAccounts());
        await bot.answerCallbackQuery(query.id, {
          text: `🔥 All ${getMasterAccounts().length} selected`,
        });
        try {
          await sendAccountsMenu(query, chatId);
        } catch (e) {}
        break;

      case "acc_none":
        setSelectedAccounts([]);
        await bot.answerCallbackQuery(query.id, { text: "❌ Cleared" });
        try {
          await sendAccountsMenu(query, chatId);
        } catch (e) {}
        break;

      case "acc_t": {
        // handled by the dynamic prefix match above
        break;
      }
      case "edit_concurrency":
        await bot.answerCallbackQuery(query.id);
        userStates[chatId] = { step: "waiting_concurrency" };
        await bot.editMessageText(
          `📝 *Concurrency*\n\nCurrent: \`${currentConfig.concurrency}\`\n\nHow many accounts should run at the same time (side-by-side windows).\nSend a number (1 or higher).\nSend /cancel to go back.`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [{ text: "🔙 Back", callback_data: "menu_main" }],
              ],
            },
          },
        );
        break;

      case "edit_main_account":
        await bot.answerCallbackQuery(query.id);
        userStates[chatId] = { step: "waiting_main_account" };
        await bot.editMessageText(
          `📝 *Main Account*\n\nCurrent: \`@${currentConfig.mainAccount}\`\n\nSend the username WITHOUT @ — the account that owns the end url and fixes the left out posts.\nIt must be logged in on its Chrome profile.\nSend /cancel to go back.`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [{ text: "🔙 Back", callback_data: "menu_main" }],
              ],
            },
          },
        );
        break;

      case "menu_help":
        await bot.answerCallbackQuery(query.id);
        await bot.editMessageText(
          `🤖 *Quick Help*\n\n*Controls:*\n▶️ Start - Begin automation\n⏸️ Stop - Stop automation  \n🔄 Restart - Stop and start again\n⚙️ Settings - Change configuration\n📊 Status - Live progress\n\n*Configuration:*\nTap Settings to change:\n• Target profile/tweet\n• Repeat count\n• Actions (like, bookmark, etc.)\n\n*Tips:*\n• Menu stays updated automatically\n• Use Settings to customize everything\n• Status updates when process starts/stops`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [{ text: "🔙 Back to Main", callback_data: "menu_main" }],
              ],
            },
          },
        );
        break;

      case "edit_repeat":
        await bot.answerCallbackQuery(query.id);
        userStates[chatId] = { step: "waiting_repeat" };
        await bot.editMessageText(
          `📝 *New Repeat Count*\n\nCurrent: \`${currentConfig.repeat}\`\n\nSend a number (0 or higher).\nSend /cancel to go back.`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            parse_mode: "Markdown",
          },
        );
        break;

      case "edit_stop_url":
        await bot.answerCallbackQuery(query.id);
        userStates[chatId] = { step: "waiting_stop_url" };
        await bot.editMessageText(
          `📝 *New Target Tweet*\n\nCurrent: \`${currentConfig.stopUrl || "No limit"}\`\n\nSend a tweet URL or "none" for no limit.\nSend /cancel to go back.`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            parse_mode: "Markdown",
          },
        );
        break;

      case "edit_actions":
        await bot.answerCallbackQuery(query.id);
        await bot.editMessageText(
          `✅ *Toggle Actions*\n\n${formatConfig()}\n\nTap to toggle:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            parse_mode: "Markdown",
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: currentConfig.actions.like ? "❤️ ✅ Like" : "❤️ Like",
                    callback_data: "toggle_like",
                  },
                  {
                    text: currentConfig.actions.bookmark
                      ? "🔖 ✅ Bookmark"
                      : "🔖 Bookmark",
                    callback_data: "toggle_bookmark",
                  },
                ],
                [
                  {
                    text: currentConfig.actions.retweet
                      ? "🔁 ✅ Retweet"
                      : "🔁 Retweet",
                    callback_data: "toggle_retweet",
                  },
                  {
                    text: currentConfig.actions.comment
                      ? "✍️ ✅ Comment"
                      : "✍️ Comment",
                    callback_data: "toggle_comment",
                  },
                ],
                [{ text: "💾 Save & Back", callback_data: "save_settings" }],
                [{ text: "❌ Cancel", callback_data: "menu_main" }],
              ],
            },
          },
        );
        break;

      case "toggle_like":
        currentConfig.actions.like = !currentConfig.actions.like;
        await bot.answerCallbackQuery(query.id, {
          text: currentConfig.actions.like ? "❤️ On" : "❤️ Off",
        });
        await updateActionsMenu(query.message, chatId);
        break;

      case "toggle_bookmark":
        currentConfig.actions.bookmark = !currentConfig.actions.bookmark;
        await bot.answerCallbackQuery(query.id, {
          text: currentConfig.actions.bookmark ? "🔖 On" : "🔖 Off",
        });
        await updateActionsMenu(query.message, chatId);
        break;

      case "toggle_retweet":
        currentConfig.actions.retweet = !currentConfig.actions.retweet;
        await bot.answerCallbackQuery(query.id, {
          text: currentConfig.actions.retweet ? "🔁 On" : "🔁 Off",
        });
        await updateActionsMenu(query.message, chatId);
        break;

      case "toggle_comment":
        currentConfig.actions.comment = !currentConfig.actions.comment;
        await bot.answerCallbackQuery(query.id, {
          text: currentConfig.actions.comment ? "✍️ On" : "✍️ Off",
        });
        await updateActionsMenu(query.message, chatId);
        break;

      case "save_settings":
        saveConfig();
        await bot.answerCallbackQuery(query.id, { text: "Settings saved!" });
        await bot.editMessageText(getMainMenu(), {
          chat_id: chatId,
          message_id: query.message.message_id,
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [
              [
                { text: "▶️ Start", callback_data: "action_start" },
                { text: "⏸️ Stop", callback_data: "action_stop" },
              ],
              [
                { text: "🔄 Restart", callback_data: "action_restart" },
                { text: "⚙️ Settings", callback_data: "menu_settings" },
              ],
              [
                { text: "📊 Status", callback_data: "action_status" },
                { text: "❓ Help", callback_data: "menu_help" },
              ],
            ],
          },
        });
        delete userStates[chatId];
        break;

      case "reset_defaults":
        currentConfig = { ...DEFAULT_CONFIG };
        saveConfig();
        await bot.answerCallbackQuery(query.id, { text: "Reset to defaults!" });
        await bot.editMessageText(getMainMenu(), {
          chat_id: chatId,
          message_id: query.message.message_id,
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [
              [
                { text: "▶️ Start", callback_data: "action_start" },
                { text: "⏸️ Stop", callback_data: "action_stop" },
              ],
              [
                { text: "🔄 Restart", callback_data: "action_restart" },
                { text: "⚙️ Settings", callback_data: "menu_settings" },
              ],
              [
                { text: "📊 Status", callback_data: "action_status" },
                { text: "❓ Help", callback_data: "menu_help" },
              ],
            ],
          },
        });
        delete userStates[chatId];
        break;

      default:
        await bot.answerCallbackQuery(query.id, { text: "Unknown action" });
    }
  } catch (error) {
    console.error("Callback error:", error.message);
    await bot.answerCallbackQuery(query.id, { text: "Error occurred" });
  }
});

// Helper function to update actions menu
async function updateActionsMenu(message, chatId) {
  try {
    await bot.editMessageReplyMarkup(
      {
        inline_keyboard: [
          [
            {
              text: currentConfig.actions.like ? "❤️ ✅ Like" : "❤️ Like",
              callback_data: "toggle_like",
            },
            {
              text: currentConfig.actions.bookmark
                ? "🔖 ✅ Bookmark"
                : "🔖 Bookmark",
              callback_data: "toggle_bookmark",
            },
          ],
          [
            {
              text: currentConfig.actions.retweet
                ? "🔁 ✅ Retweet"
                : "🔁 Retweet",
              callback_data: "toggle_retweet",
            },
            {
              text: currentConfig.actions.comment
                ? "✍️ ✅ Comment"
                : "✍️ Comment",
              callback_data: "toggle_comment",
            },
          ],
          [{ text: "💾 Save & Back", callback_data: "save_settings" }],
          [{ text: "❌ Cancel", callback_data: "menu_main" }],
        ],
      },
      { chat_id: chatId, message_id: message.message_id },
    );
  } catch (error) {
    console.error("Update actions error:", error.message);
  }
}

// ================== MESSAGE HANDLER ==================
bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;

  if (!text) return;

  // /cancel or /back → abort any pending input and return to the main menu
  const t = text.trim().toLowerCase();
  if (t === "/cancel" || t === "/back") {
    delete userStates[chatId];
    await sendMainMenu(chatId);
    return;
  }

  if (text.startsWith("/")) return;

  if (!isAuthorized(chatId)) {
    return;
  }

  const state = userStates[chatId];
  if (!state) {
    await bot.sendMessage(chatId, "Use the menu buttons or /start");
    return;
  }

  try {
    switch (state.step) {
      case "waiting_repeat":
        const repeat = parseInt(text);
        if (!isNaN(repeat) && repeat >= 0) {
          currentConfig.repeat = repeat;
          saveConfig();
          delete userStates[chatId];
          await bot.sendMessage(chatId, `Repeat set to ${repeat}x`, {
            reply_markup: {
              inline_keyboard: [
                [{ text: "🔙 Back to Main", callback_data: "menu_main" }],
              ],
            },
          });
        } else {
          await bot.sendMessage(
            chatId,
            "Send a valid number (0 or higher). /cancel to go back.",
          );
        }
        break;

      case "waiting_stop_url":
        if (text.toLowerCase() === "none") {
          currentConfig.stopUrl = null;
          saveConfig();
          delete userStates[chatId];
          await bot.sendMessage(chatId, "Target tweet removed - no limit set", {
            reply_markup: {
              inline_keyboard: [
                [{ text: "🔙 Back to Main", callback_data: "menu_main" }],
              ],
            },
          });
        } else if (text.startsWith("http")) {
          currentConfig.stopUrl = text;
          saveConfig();
          delete userStates[chatId];
          const profileUrl = extractProfileUrl(text);
          await bot.sendMessage(
            chatId,
            `Target updated!\nProfile: ${profileUrl}`,
            {
              reply_markup: {
                inline_keyboard: [
                  [{ text: "🔙 Back to Main", callback_data: "menu_main" }],
                ],
              },
            },
          );
        } else {
          await bot.sendMessage(
            chatId,
            'Send a URL or "none". /cancel to go back.',
          );
        }
        break;

      case "waiting_concurrency": {
        const n = parseInt(text.trim());
        if (!isNaN(n) && n >= 1 && n <= 24) {
          currentConfig.concurrency = n;
          saveConfig();
          delete userStates[chatId];
          await bot.sendMessage(chatId, `⚡ Concurrency set to ${n}`, {
            reply_markup: {
              inline_keyboard: [
                [{ text: "🔙 Back to Main", callback_data: "menu_main" }],
              ],
            },
          });
        } else {
          await bot.sendMessage(
            chatId,
            "Send a number between 1 and 24. /cancel to go back.",
          );
        }
        break;
      }

      case "waiting_main_account": {
        const name = text.replace(/^@/, "").trim();
        if (/^[A-Za-z0-9_]{1,15}$/.test(name)) {
          currentConfig.mainAccount = name;
          saveConfig();
          delete userStates[chatId];
          await bot.sendMessage(chatId, `👤 Main account set to @${name}`, {
            reply_markup: {
              inline_keyboard: [
                [{ text: "🔙 Back to Main", callback_data: "menu_main" }],
              ],
            },
          });
        } else {
          await bot.sendMessage(
            chatId,
            "Send a valid username (letters, numbers, underscore, max 15). /cancel to go back.",
          );
        }
        break;
      }

      default:
        delete userStates[chatId];
        await bot.sendMessage(chatId, "Use /start to begin");
    }
  } catch (error) {
    console.error("Message handler error:", error.message);
    await bot.sendMessage(chatId, "Error processing input");
  }
});

// ================== ERROR HANDLING ==================
bot.on("polling_error", (error) => {
  console.error("Polling error:", error.message);
});

// ================== STARTUP ==================
loadConfig();
console.log("Telesix Controller ready");

// Graceful shutdown
async function gracefulShutdown(signal) {
  if (currentProcess) {
    try {
      currentProcess.kill("SIGTERM");
    } catch (e) {}
    try {
      currentProcess.kill("SIGINT");
    } catch (e) {}

    if (process.platform === "win32") {
      try {
        execSync(`taskkill /F /PID ${currentProcess.pid}`, { stdio: "ignore" });
      } catch (e) {}
      try {
        execSync("taskkill /F /IM chrome.exe", { stdio: "ignore" });
      } catch (e) {}
    } else {
      try {
        execSync(`pkill -P ${currentProcess.pid}`, { stdio: "ignore" });
      } catch (e) {}
      try {
        execSync("pkill chrome", { stdio: "ignore" });
      } catch (e) {}
    }
  }

  try {
    bot.stopPolling();
  } catch (e) {}
  process.exit(0);
}

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGHUP", () => gracefulShutdown("SIGHUP"));

if (process.platform === "win32") {
  process.on("SIGBREAK", () => gracefulShutdown("SIGBREAK"));
}

import {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  Events,
  MessageFlags,
} from "discord.js";
import { spawn, execSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// ES module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ================== CONFIGURATION ==================
// ⚠️ Create a NEW application in the Discord Developer Portal for DiscSix
// (don't reuse the disctwit token) and paste its token below.
const DISCORD_BOT_TOKEN =
  process.env.DISCSIX_BOT_TOKEN ||
  "MTU1NTg5NzMwNTc3NTg2OTk3Mg.GcUoVr.Xvb8NXPnx4Rl6NfaGyiQn7sdMfIB9pJGY0cEhg";

// Discord USER IDs allowed to use the bot. Pre-filled with the same ID
// already authorized in disctwit.js.
const AUTHORIZED_USER_IDS = ["1511426464220844281"];

// No webhook needed: discsix.js posts its final report (account names,
// left-out list) directly through Discord's REST API as this bot. The
// controller passes its own token + the channel id to the child via env.

const CONFIG_FILE = path.join(__dirname, "discsix-config.json");

// This bot's command prefix. Kept separate from disctwit.js ("!") so both
// bots can live in the same server without answering each other's commands.
const COMMAND_PREFIX = "!ts";

// ================== DEFAULT CONFIGURATION ==================
// Fallback master list of accounts (discsix.js has the same list)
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
  "heat1",
  "heat2",
  "heat3",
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
let userStates = {}; // userId -> {step}
let lastStatus = null; // latest PROGRESS_JSON emitted by discsix.js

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

// ================== GLOBAL ERROR HANDLERS ==================
// Never let an error kill the process — the bot must stay online
process.on("uncaughtException", (err) => {
  console.error("❌ Uncaught Exception:", err.message);
  console.error("Stack:", err.stack);
  // Don't exit - keep the bot running
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("❌ Unhandled Rejection at:", promise, "reason:", reason);
  // Don't exit - keep the bot running
});

// ================== DISCORD BOT SETUP ==================
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent, // ⚠️ must ALSO be enabled in the Developer Portal → Bot → Privileged Gateway Intents
  ],
});

function isAuthorized(userId) {
  return AUTHORIZED_USER_IDS.includes(userId);
}

// ================== MENU PAYLOAD BUILDERS ==================
// (Discord replacement for Telegram's editMessageText + reply_markup combo)
function mainMenuRows() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("action_start")
        .setLabel("▶️ Start")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId("action_stop")
        .setLabel("⏸️ Stop")
        .setStyle(ButtonStyle.Danger),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("action_restart")
        .setLabel("🔄 Restart")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId("menu_settings")
        .setLabel("⚙️ Settings")
        .setStyle(ButtonStyle.Secondary),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("action_status")
        .setLabel("📊 Status")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("menu_help")
        .setLabel("❓ Help")
        .setStyle(ButtonStyle.Secondary),
    ),
  ];
}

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

  return `⚙️ Current Settings

👤 Profile: \`${profileUrl}\`

🛑 Stop at: \`${currentConfig.stopUrl || "No limit"}\`

🔁 Repeat: \`${currentConfig.repeat}x\` | ⚡ Concurrency: \`${currentConfig.concurrency}\`

🤖 Auto Leftout Fix: ${currentConfig.autoFix ? "✅ ON" : "❌ OFF"} | 👤 Main: \`@${currentConfig.mainAccount}\`

👥 Accounts: \`${getSelectedAccounts().length}/${getMasterAccounts().length}\`

🎯 Actions: ${enabledActions}`;
}

function getMainMenu() {
  const statusEmoji = currentProcess ? "🟢" : "🔴";
  const statusText = currentProcess ? "Running" : "Stopped";
  const uptime = currentProcess
    ? `${Math.floor((Date.now() - currentProcess.startTime) / 1000)}s`
    : "--";

  return `✨ DiscSix Automation

${statusEmoji} Status: **${statusText}** | ⏱️ ${uptime}s

${formatConfig()}

💡 Progress updates and the final name report appear right here in this channel.`;
}

function mainMenuPayload() {
  return { content: getMainMenu(), components: mainMenuRows() };
}

function helpText() {
  return `🤖 Quick Help

**Controls:**
▶️ Start - Begin automation
⏸️ Stop - Stop automation
🔄 Restart - Stop and start again
⚙️ Settings - Change configuration
📊 Status - Live progress

**Configuration:**
Tap Settings to change:
• Target profile/tweet
• Repeat count
• Concurrency (accounts running at the same time)
• Auto Leftout Fix + main account
• Accounts (which alts run)
• Actions (like, bookmark, etc.)

**Tips:**
• This bot only answers \`${COMMAND_PREFIX}\` commands — disctwit only answers \`!\` commands, so they never clash
• The final report (usernames, left-out list) is posted by discsix.js itself, as this bot, right into the channel where you pressed Start`;
}

function settingsPayload() {
  return {
    content: `⚙️ Settings\n\n${formatConfig()}\n\nChoose what to edit:`,
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("edit_stop_url")
          .setLabel("🎯 Target Tweet")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("edit_repeat")
          .setLabel("🔁 Repeat Count")
          .setStyle(ButtonStyle.Primary),
      ),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("edit_concurrency")
          .setLabel(`⚡ Concurrency: ${currentConfig.concurrency}`)
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("toggle_auto_fix")
          .setLabel(
            currentConfig.autoFix ? "🤖 Auto Fix ✅" : "🤖 Auto Fix ❌",
          )
          .setStyle(
            currentConfig.autoFix
              ? ButtonStyle.Success
              : ButtonStyle.Secondary,
          ),
      ),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("edit_main_account")
          .setLabel(`👤 Main: @${currentConfig.mainAccount}`)
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("menu_accounts")
          .setLabel(
            `👥 Accounts (${getSelectedAccounts().length}/${getMasterAccounts().length})`,
          )
          .setStyle(ButtonStyle.Primary),
      ),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("edit_actions")
          .setLabel("✅ Toggle Actions")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId("reset_defaults")
          .setLabel("🔄 Reset Defaults")
          .setStyle(ButtonStyle.Secondary),
      ),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("save_settings")
          .setLabel("💾 Save & Back")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("menu_main")
          .setLabel("❌ Cancel")
          .setStyle(ButtonStyle.Danger),
      ),
    ],
  };
}

// Accounts selection menu — quick-size buttons scaled to the list size
// (8 / 16 / 24 ... then All), one toggle button per account, select all /
// clear. Quick button n = select the FIRST n accounts. Discord caps a message
// at 5 rows of 5 buttons, so the toggles are paginated (15 per page).
const ACCOUNTS_PER_PAGE = 15;
let accountsPage = 0;

function accountsPayload() {
  const master = getMasterAccounts();
  const selected = getSelectedAccounts();
  const selSet = new Set(selected);

  const pageCount = Math.max(1, Math.ceil(master.length / ACCOUNTS_PER_PAGE));
  if (accountsPage >= pageCount) accountsPage = pageCount - 1;
  if (accountsPage < 0) accountsPage = 0;
  const pageAccounts = master.slice(
    accountsPage * ACCOUNTS_PER_PAGE,
    (accountsPage + 1) * ACCOUNTS_PER_PAGE,
  );

  const rows = [];

  // Quick-size buttons: 8, 16, 24 ... (capped so the row stays ≤ 5 buttons)
  const quickRow = [];
  for (
    let n = 8;
    n < master.length && quickRow.length < 3;
    n += 8
  ) {
    quickRow.push(
      new ButtonBuilder()
        .setCustomId(`acc_n_${n}`)
        .setLabel(`⚡ ${n}`)
        .setStyle(ButtonStyle.Secondary),
    );
  }
  quickRow.push(
    new ButtonBuilder()
      .setCustomId("acc_all")
      .setLabel(`🔥 All (${master.length})`)
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId("acc_none")
      .setLabel("❌ Clear")
      .setStyle(ButtonStyle.Danger),
  );
  rows.push(new ActionRowBuilder().addComponents(...quickRow));

  // Individual toggles, 5 per row
  for (let i = 0; i < pageAccounts.length; i += 5) {
    rows.push(
      new ActionRowBuilder().addComponents(
        ...pageAccounts.slice(i, i + 5).map((name) =>
          new ButtonBuilder()
            .setCustomId(`acc_t_${name}`)
            .setLabel(`${selSet.has(name) ? "✅" : "▫️"} ${name}`)
            .setStyle(
              selSet.has(name)
                ? ButtonStyle.Success
                : ButtonStyle.Secondary,
            ),
        ),
      ),
    );
  }

  // Pagination + back row
  rows.push(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("acc_prev")
        .setLabel("◀️ Prev")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(accountsPage === 0),
      new ButtonBuilder()
        .setCustomId("acc_page")
        .setLabel(`📄 ${accountsPage + 1}/${pageCount}`)
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(true),
      new ButtonBuilder()
        .setCustomId("acc_next")
        .setLabel("Next ▶️")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(accountsPage >= pageCount - 1),
      new ButtonBuilder()
        .setCustomId("menu_settings")
        .setLabel("🔙 Back to Settings")
        .setStyle(ButtonStyle.Secondary),
    ),
  );

  return {
    content: `👥 **Accounts** — ${selected.length}/${master.length} selected\n\n⚡ buttons select the first N accounts.\nTap a name to select/unselect it.`,
    components: rows,
  };
}

function actionsPayload() {
  const a = currentConfig.actions;
  const toggle = (id, label, on) =>
    new ButtonBuilder()
      .setCustomId(id)
      .setLabel(on ? `${label} ✅` : label)
      .setStyle(on ? ButtonStyle.Success : ButtonStyle.Secondary);

  return {
    content: `✅ Toggle Actions\n\n${formatConfig()}\n\nTap to toggle:`,
    components: [
      new ActionRowBuilder().addComponents(
        toggle("toggle_like", "❤️ Like", a.like),
        toggle("toggle_bookmark", "🔖 Bookmark", a.bookmark),
      ),
      new ActionRowBuilder().addComponents(
        toggle("toggle_retweet", "🔁 Retweet", a.retweet),
        toggle("toggle_comment", "✍️ Comment", a.comment),
      ),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("save_settings")
          .setLabel("💾 Save & Back")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("menu_main")
          .setLabel("❌ Cancel")
          .setStyle(ButtonStyle.Danger),
      ),
    ],
  };
}

// ================== PROCESS MANAGEMENT ==================
function killProcess(proc) {
  try {
    proc.kill("SIGTERM");
  } catch (e) {}
  try {
    proc.kill("SIGINT");
  } catch (e) {}

  if (process.platform === "win32") {
    try {
      execSync(`taskkill /F /PID ${proc.pid}`, { stdio: "ignore" });
    } catch (e) {}
  } else {
    try {
      execSync(`pkill -P ${proc.pid}`, { stdio: "ignore" });
    } catch (e) {}
  }
}

function killAllChrome() {
  try {
    if (process.platform === "win32") {
      execSync("taskkill /F /IM chrome.exe", { stdio: "ignore" });
    } else {
      execSync("pkill chrome", { stdio: "ignore" });
    }
  } catch (e) {}
}

function startDiscsix(channelId) {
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
      "discsix.js",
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
      env: {
        ...process.env,
        // discsix.js reads these and posts its report into this channel
        // as this bot via the Discord REST API
        DISCORD_BOT_TOKEN: DISCORD_BOT_TOKEN,
        DISCORD_CHANNEL_ID: channelId,
      },
    });

    currentProcess.startTime = Date.now();
    currentProcess.killed = false;
    currentProcess.channelId = channelId; // remember where to report completion

    // Capture stdout — per-account lines are intentionally NOT forwarded.
    // discsix.js only emits PROGRESS_JSON lines (cached for the Status
    // button) and posts the final report itself via the Discord REST API.
    currentProcess.stdout.on("data", (data) => {
      const output = data.toString();
      parseAndBroadcastProgress(output);
    });

    // Capture stderr for errors
    currentProcess.stderr.on("data", (data) => {
      const output = data.toString();
      if (output.includes("Error") || output.includes("error")) {
        sendToChannel(currentProcess.channelId, `⚠️ Error: ${output.trim()}`);
      }
    });

    currentProcess.on("close", (code) => {
      if (currentProcess) {
        const finishedChannel = currentProcess.channelId;
        currentProcess.killed = true;
        currentProcess = null;
        sendToChannel(finishedChannel, `✅ Process completed (exit code: ${code})`);
      }
    });

    currentProcess.on("error", () => {
      if (currentProcess) {
        const finishedChannel = currentProcess.channelId;
        currentProcess.killed = true;
        currentProcess = null;
        sendToChannel(finishedChannel, `❌ Process error occurred`);
      }
    });

    return { success: true, message: "Started successfully!" };
  } catch (error) {
    currentProcess = null;
    return { success: false, message: `Failed: ${error.message}` };
  }
}

function stopDiscsix() {
  if (!currentProcess) {
    return { success: false, message: "Not running!" };
  }

  try {
    const proc = currentProcess;
    killProcess(proc);
    killAllChrome();

    currentProcess.killed = true;
    currentProcess = null;

    return { success: true, message: "Stopped completely!" };
  } catch (error) {
    return { success: false, message: `Failed: ${error.message}` };
  }
}

function restartDiscsix(channelId) {
  stopDiscsix();

  setTimeout(() => {
    if (currentProcess) {
      currentProcess.killed = true;
      currentProcess = null;
    }
    killAllChrome();
    const startResult = startDiscsix(channelId);
    sendToChannel(channelId, startResult.message);
  }, 2000);

  return { success: true, message: "Restarting..." };
}

// Send a plain message to a channel by id
async function sendToChannel(channelId, content) {
  if (!channelId) return;
  try {
    const channel = await client.channels.fetch(channelId);
    await channel.send(content);
  } catch (error) {
    console.error(`Send to channel ${channelId} failed:`, error.message);
  }
}

// Parse progress output — discsix.js emits PROGRESS_JSON:{...} lines with the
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
  let msg = `📊 **Live Status**\n\n`;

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

// ================== COMMAND HANDLER (messages) ==================
client.on(Events.MessageCreate, async (msg) => {
  try {
    if (msg.author.bot) return;

    const userId = msg.author.id;
    const text = msg.content || "";

    console.log(`📩 Message received from ${userId}: ${text}`);

    // Only react to our own prefix — everything else belongs to other bots
    // or is plain conversation, so we stay silent.
    if (!text.startsWith(COMMAND_PREFIX)) return;

    // Don't swallow prefixed commands that aren't ours, like "!tsx" —
    // only exact-prefix commands proceed.
    const command = text.slice(COMMAND_PREFIX.length).trim().toLowerCase();

    if (!isAuthorized(userId)) {
      await msg.channel.send(
        `❌ You are not authorized to use this bot.\nYour Discord ID: \`${userId}\``,
      );
      return;
    }

    // Main menu
    if (command === "" || command === "start" || command === "menu") {
      delete userStates[userId];
      await msg.channel.send(mainMenuPayload());
      return;
    }

    if (command === "help") {
      await msg.channel.send({ content: helpText() });
      return;
    }

    if (command === "cancel") {
      delete userStates[userId];
      await msg.channel.send("✅ Cancelled. Use the menu or !ts to go back.");
      return;
    }

    // Waiting-for-text-input states (from the Settings menu)
    const state = userStates[userId];
    if (state?.step === "waiting_repeat") {
      const repeat = parseInt(command);
      if (!isNaN(repeat) && repeat >= 0) {
        currentConfig.repeat = repeat;
        saveConfig();
        delete userStates[userId];
        await msg.channel.send({
          content: `Repeat set to ${repeat}x`,
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("menu_main")
                .setLabel("🔙 Back to Main")
                .setStyle(ButtonStyle.Secondary),
            ),
          ],
        });
      } else {
        await msg.channel.send(
          "Send a valid number (0 or higher). !ts cancel to go back.",
        );
      }
      return;
    }

    if (state?.step === "waiting_stop_url") {
      if (command === "none") {
        currentConfig.stopUrl = null;
        saveConfig();
        delete userStates[userId];
        await msg.channel.send({
          content: "Target tweet removed - no limit set",
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("menu_main")
                .setLabel("🔙 Back to Main")
                .setStyle(ButtonStyle.Secondary),
            ),
          ],
        });
      } else if (command.startsWith("http")) {
        currentConfig.stopUrl = text.slice(COMMAND_PREFIX.length).trim();
        saveConfig();
        delete userStates[userId];
        const profileUrl = extractProfileUrl(currentConfig.stopUrl);
        await msg.channel.send({
          content: `Target updated!\nProfile: ${profileUrl}`,
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("menu_main")
                .setLabel("🔙 Back to Main")
                .setStyle(ButtonStyle.Secondary),
            ),
          ],
        });
      } else {
        await msg.channel.send(
          'Send a URL or "none". !ts cancel to go back.',
        );
      }
      return;
    }

    await msg.channel.send(
      `❓ Unknown command. Send \`${COMMAND_PREFIX}\` for the main menu.`,
    );
  } catch (error) {
    console.error("Message handler error:", error.message);
  }
});

// ================== MODAL HANDLER (popup forms) ==================
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isModalSubmit()) return;

  const userId = interaction.user.id;

  console.log(`📝 Modal submitted: ${interaction.customId} by user ${userId}`);

  try {
    if (!isAuthorized(userId)) {
      await interaction.reply({
        content: "❌ Not authorized",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (interaction.customId === "modal_repeat") {
      const raw = interaction.fields
        .getTextInputValue("repeat_input")
        .trim();
      const repeat = parseInt(raw);

      if (isNaN(repeat) || repeat < 0) {
        await interaction.reply({
          content: "❌ Send a valid number (0 or higher). Open Settings again.",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      currentConfig.repeat = repeat;
      saveConfig();
      delete userStates[userId];

      // Update the message the modal was opened from, back to the main menu
      await interaction.update(mainMenuPayload());
      return;
    }

    if (interaction.customId === "modal_stop_url") {
      const raw = interaction.fields
        .getTextInputValue("stop_url_input")
        .trim();

      // Empty field or "none" clears the limit; anything else is saved as-is
      currentConfig.stopUrl =
        raw === "" || raw.toLowerCase() === "none" ? null : raw;
      saveConfig();
      delete userStates[userId];

      const profileUrl = extractProfileUrl(currentConfig.stopUrl);
      console.log(
        `🎯 Target updated: ${currentConfig.stopUrl || "no limit"} (profile: ${profileUrl})`,
      );

      await interaction.update(mainMenuPayload());
      return;
    }

    if (interaction.customId === "modal_concurrency") {
      const raw = interaction.fields
        .getTextInputValue("concurrency_input")
        .trim();
      const n = parseInt(raw);

      if (isNaN(n) || n < 1 || n > 24) {
        await interaction.reply({
          content:
            "❌ Send a number between 1 and 24. Open Settings again.",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      currentConfig.concurrency = n;
      saveConfig();
      delete userStates[userId];

      await interaction.update(mainMenuPayload());
      return;
    }

    if (interaction.customId === "modal_main_account") {
      const name = interaction.fields
        .getTextInputValue("main_account_input")
        .replace(/^@/, "")
        .trim();

      if (!/^[A-Za-z0-9_]{1,15}$/.test(name)) {
        await interaction.reply({
          content:
            "❌ Invalid username (letters, numbers, underscore, max 15). Open Settings again.",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      currentConfig.mainAccount = name;
      saveConfig();
      delete userStates[userId];

      await interaction.update(mainMenuPayload());
      return;
    }

    await interaction.reply({
      content: "❌ Unknown form",
      flags: MessageFlags.Ephemeral,
    });
  } catch (error) {
    console.error("Modal handler error:", error.message);
    try {
      if (
        interaction.isRepliable() &&
        !interaction.replied &&
        !interaction.deferred
      ) {
        await interaction.reply({
          content: "❌ Error occurred",
          flags: MessageFlags.Ephemeral,
        });
      }
    } catch (replyError) {
      console.log("Could not reply to modal:", replyError.message);
    }
  }
});

// ================== BUTTON HANDLER ==================
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isButton()) return;

  const userId = interaction.user.id;
  const data = interaction.customId;

  console.log(`🔘 Button clicked: ${data} by user ${userId}`);

  try {
    if (!isAuthorized(userId)) {
      await interaction.reply({
        content: "❌ Not authorized",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    // Dynamic account-selection callbacks (must run before the fixed switch)
    if (data.startsWith("acc_t_")) {
      const name = data.slice("acc_t_".length);
      const master = getMasterAccounts();
      if (!master.includes(name)) {
        await interaction.reply({
          content: "❌ Unknown account",
          flags: MessageFlags.Ephemeral,
        });
        return;
      }
      const sel = new Set(getSelectedAccounts());
      const nowSelected = !sel.has(name);
      if (nowSelected) sel.add(name);
      else sel.delete(name);
      setSelectedAccounts([...sel]);
      await interaction.update(accountsPayload());
      return;
    }

    if (data.startsWith("acc_n_")) {
      const n = parseInt(data.slice("acc_n_".length));
      const master = getMasterAccounts();
      const take = master.slice(0, Math.min(n, master.length));
      setSelectedAccounts(take);
      await interaction.update(accountsPayload());
      return;
    }

    switch (data) {
      case "action_start": {
        const startResult = startDiscsix(interaction.channelId);
        await interaction.update(mainMenuPayload());
        await interaction.channel.send(startResult.message);
        break;
      }

      case "action_stop": {
        const stopResult = stopDiscsix();
        await interaction.update(mainMenuPayload());
        await interaction.channel.send(stopResult.message);
        break;
      }

      case "action_restart": {
        const restartResult = restartDiscsix(interaction.channelId);
        await interaction.update(mainMenuPayload());
        await interaction.channel.send(restartResult.message);
        break;
      }

      case "action_status": {
        await interaction.update(mainMenuPayload());
        await interaction.channel.send(formatStatus());
        break;
      }

      case "menu_main":
        delete userStates[userId];
        await interaction.update(mainMenuPayload());
        break;

      case "menu_settings":
        delete userStates[userId];
        await interaction.update(settingsPayload());
        break;

      case "menu_help":
        await interaction.update({
          content: helpText(),
          components: [
            new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId("menu_main")
                .setLabel("🔙 Back to Main")
                .setStyle(ButtonStyle.Secondary),
            ),
          ],
        });
        break;

      case "edit_repeat": {
        // Open a native modal form — no chat message needed, so nothing
        // can leak to the other bot or time out as a text input
        const modal = new ModalBuilder()
          .setCustomId("modal_repeat")
          .setTitle("🔁 Repeat Count");
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId("repeat_input")
              .setLabel("New repeat count (0 or higher)")
              .setStyle(TextInputStyle.Short)
              .setValue(String(currentConfig.repeat))
              .setRequired(true),
          ),
        );
        await interaction.showModal(modal);
        break;
      }

      case "edit_stop_url": {
        const modal = new ModalBuilder()
          .setCustomId("modal_stop_url")
          .setTitle("🎯 Target Tweet");
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId("stop_url_input")
              .setLabel("Tweet URL (or 'none' for no limit)")
              .setStyle(TextInputStyle.Short)
              .setValue(currentConfig.stopUrl || "")
              .setRequired(false),
          ),
        );
        await interaction.showModal(modal);
        break;
      }

      case "edit_actions":
        await interaction.update(actionsPayload());
        break;

      case "menu_accounts": {
        delete userStates[userId];
        accountsPage = 0;
        await interaction.update(accountsPayload());
        break;
      }

      case "acc_all":
        setSelectedAccounts(getMasterAccounts());
        await interaction.update(accountsPayload());
        break;

      case "acc_none":
        setSelectedAccounts([]);
        await interaction.update(accountsPayload());
        break;

      case "acc_prev":
        accountsPage--;
        await interaction.update(accountsPayload());
        break;

      case "acc_next":
        accountsPage++;
        await interaction.update(accountsPayload());
        break;

      case "edit_concurrency": {
        // Open a native modal form — same pattern as repeat / target tweet
        const modal = new ModalBuilder()
          .setCustomId("modal_concurrency")
          .setTitle("⚡ Concurrency");
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId("concurrency_input")
              .setLabel("Accounts running at the same time (1-24)")
              .setStyle(TextInputStyle.Short)
              .setValue(String(currentConfig.concurrency))
              .setRequired(true),
          ),
        );
        await interaction.showModal(modal);
        break;
      }

      case "edit_main_account": {
        const modal = new ModalBuilder()
          .setCustomId("modal_main_account")
          .setTitle("👤 Main Account");
        modal.addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId("main_account_input")
              .setLabel("Username without @ (fixes left outs)")
              .setStyle(TextInputStyle.Short)
              .setValue(currentConfig.mainAccount || "")
              .setRequired(true),
          ),
        );
        await interaction.showModal(modal);
        break;
      }

      case "toggle_auto_fix":
        currentConfig.autoFix = !currentConfig.autoFix;
        saveConfig();
        await interaction.update(settingsPayload());
        break;

      case "toggle_like":
        currentConfig.actions.like = !currentConfig.actions.like;
        await interaction.update(actionsPayload());
        break;

      case "toggle_bookmark":
        currentConfig.actions.bookmark = !currentConfig.actions.bookmark;
        await interaction.update(actionsPayload());
        break;

      case "toggle_retweet":
        currentConfig.actions.retweet = !currentConfig.actions.retweet;
        await interaction.update(actionsPayload());
        break;

      case "toggle_comment":
        currentConfig.actions.comment = !currentConfig.actions.comment;
        await interaction.update(actionsPayload());
        break;

      case "save_settings":
        saveConfig();
        delete userStates[userId];
        await interaction.update(mainMenuPayload());
        break;

      case "reset_defaults":
        currentConfig = { ...DEFAULT_CONFIG };
        saveConfig();
        delete userStates[userId];
        await interaction.update(mainMenuPayload());
        break;

      default:
        await interaction.reply({
          content: "❌ Unknown action",
          flags: MessageFlags.Ephemeral,
        });
    }
  } catch (error) {
    console.error("Button handler error:", error.message);
    try {
      if (
        interaction.isRepliable() &&
        !interaction.replied &&
        !interaction.deferred
      ) {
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
client.on("error", (error) => {
  console.log(`[Discord Client Error]: ${error.message}`);
});

client.on("warn", (message) => {
  console.log(`[Discord Client Warning]: ${message}`);
});

client.on("shardDisconnect", (event, shardId) => {
  console.log(
    `[Discord] Shard ${shardId} disconnected — discord.js will auto-reconnect`,
  );
});

// ================== STARTUP ==================
client.once(Events.ClientReady, (readyClient) => {
  console.log(`🤖 DiscSix Controller Started as ${readyClient.user.tag}`);
  console.log("📡 Waiting for commands...");
  console.log("👤 Authorized User IDs:", AUTHORIZED_USER_IDS.join(", "));
  console.log(`🎯 Command prefix: ${COMMAND_PREFIX}`);
  console.log(
    `\n✨ Bot is ready! Send ${COMMAND_PREFIX} in your Discord server to open the menu`,
  );
});

loadConfig();

if (!DISCORD_BOT_TOKEN || DISCORD_BOT_TOKEN.includes("PASTE_")) {
  console.error(
    "❌ DISCORD_BOT_TOKEN not configured.\n" +
      "   Paste your DiscSix bot token into discsix-controller.js (or set DISCSIX_BOT_TOKEN).",
  );
  process.exit(1);
}

client.login(DISCORD_BOT_TOKEN);

// ================== GRACEFUL SHUTDOWN ==================
async function gracefulShutdown() {
  if (currentProcess) {
    killProcess(currentProcess);
    killAllChrome();
  }

  try {
    client.destroy();
  } catch (e) {}
  process.exit(0);
}

process.on("SIGINT", () => gracefulShutdown());
process.on("SIGTERM", () => gracefulShutdown());
process.on("SIGHUP", () => gracefulShutdown());

if (process.platform === "win32") {
  process.on("SIGBREAK", () => gracefulShutdown());
}

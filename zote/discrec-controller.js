import {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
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
// ⚠️ Create a NEW application in the Discord Developer Portal for DiscRec
// (don't reuse the discsix token) and paste its token below.
const DISCORD_BOT_TOKEN =
  process.env.DISCREC_BOT_TOKEN ||
  "MTU3MTk5OTkyMzkwODUxMzgyMw.G5eplt.VQx981boLEkHGliGmLcz7k-zr-EDG_nEv33m4E";

// Discord USER IDs allowed to use the bot (same as discsix)
const AUTHORIZED_USER_IDS = ["1511426464220844281"];

const CONFIG_FILE = path.join(__dirname, "discrec-config.json");

// This bot's command prefix. Kept separate from discsix ("!ts") so both
// bots can live in the same server without answering each other's commands.
const COMMAND_PREFIX = "!dr";

// Only these accounts can be picked when adding a task
const ALLOWED_ACCOUNTS = ["meera", "ysllexy", "black", "hibye"];

// Default actions for a new task (all on, can be toggled before saving)
const DEFAULT_ACTIONS = ["like", "repost", "bookmark"];
const ALL_ACTIONS = ["like", "repost", "bookmark", "comment"];

// Discord allows max 5 button rows per message → 3 task rows per page,
// plus a nav row and a back row.
const PAGE_SIZE = 3;

// ================== STATE MANAGEMENT ==================
let currentProcess = null;
let processStartTime = null;
let tasks = [];
let userStates = {}; // per-user add/edit-task flow state
let listPages = {}; // per-user page number of the tasks checklist
let lastChannelId = null; // where to broadcast run updates
let panels = {}; // per-user current interactive message (older ones get deleted)

// ================== PANEL HELPERS ==================
// Keep ONE interactive message per user: when a new panel opens, the old
// one is deleted so dead menus/prompts don't pile up in the channel.
async function deletePanel(userId) {
  const p = panels[userId];
  panels[userId] = null;
  if (!p) return;
  try {
    const ch = await client.channels.fetch(p.channelId);
    await ch.messages.delete(p.messageId);
  } catch (e) {}
}

// Send a fresh panel (deletes the previous one first)
async function sendPanel(channel, userId, payload) {
  await deletePanel(userId);
  const m = await channel.send(payload);
  panels[userId] = { channelId: channel.id, messageId: m.id };
  return m;
}

// Reply with a fresh panel (deletes the previous one first)
async function replyPanel(interaction, userId, payload) {
  await deletePanel(userId);
  await interaction.reply(payload);
  try {
    const m = await interaction.fetchReply();
    panels[userId] = { channelId: interaction.channelId, messageId: m.id };
  } catch (e) {}
}

// Update the panel in place (button was clicked on it)
async function updatePanel(interaction, userId, payload) {
  await interaction.update(payload);
  panels[userId] = {
    channelId: interaction.channelId,
    messageId: interaction.message.id,
  };
}

function backTasksRow() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("back_tasks")
        .setLabel("🔙 Back to Tasks")
        .setStyle(ButtonStyle.Secondary),
    ),
  ];
}

function cancelRow() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("back_main")
        .setLabel("🏠 Cancel — Main Menu")
        .setStyle(ButtonStyle.Secondary),
    ),
  ];
}

// ================== CONFIG FILE FUNCTIONS ==================
function loadConfig() {
  if (fs.existsSync(CONFIG_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
      tasks = Array.isArray(raw.tasks) ? raw.tasks : [];
    } catch (error) {
      console.error("Failed to parse config:", error.message);
      tasks = [];
    }
  } else {
    tasks = [];
  }
}

function saveConfig() {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ tasks }, null, 2));
}

// ================== TASK HELPERS ==================
function isValidTweetUrl(url) {
  try {
    const u = new URL(url);
    if (
      !["x.com", "twitter.com", "www.x.com", "www.twitter.com"].includes(
        u.hostname,
      )
    )
      return false;
    // https://x.com/<user>/status/<id>
    return /^\/[^/]+\/status\/\d+$/.test(u.pathname);
  } catch (e) {
    return false;
  }
}

// Strips ?s=46 style tracking params from a tweet link
function cleanTweetUrl(url) {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.hostname}${u.pathname}`;
  } catch (e) {
    return url;
  }
}

function taskLabel(t) {
  return `${t.id || t.account} / ${t.account}`;
}

function formatTasks(page = 0) {
  if (tasks.length === 0) {
    return "📋 No tasks yet.\n\nUse ➕ Add Task to create one.";
  }
  const selectedCount = tasks.filter((t) => t.selected === true).length;
  let msg = `📋 Tasks (${selectedCount}/${tasks.length} selected to run)\n\n`;
  tasks.forEach((t, i) => {
    msg += `${t.selected === true ? "✅" : "⬜"} ${i + 1}. ${t.id || t.account} — 👤 ${t.account}\n`;
    msg += `   ⚡ ${t.actions?.join(", ")}\n`;
  });
  const pageCount = Math.ceil(tasks.length / PAGE_SIZE);
  if (pageCount > 1) {
    msg += `\nPage ${page + 1}/${pageCount} — links shown in ✏️ edit view`;
  }
  msg += `\nTap a task to tick/untick it. ▶️ Start runs only the ✅ ones.`;
  return msg;
}

// Buttons are created per page; tasks show 3 per page (5-row Discord limit)
function taskButtons(page) {
  const rows = [];
  const start = page * PAGE_SIZE;
  const slice = tasks.slice(start, start + PAGE_SIZE);

  for (let s = 0; s < slice.length; s++) {
    const i = start + s;
    const t = slice[s];
    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`tog_${i}`)
          .setLabel(
            `${t.selected === true ? "✅" : "⬜"} ${i + 1}. ${taskLabel(t)}`.slice(
              0,
              80,
            ),
          )
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`editm_${i}`)
          .setLabel("✏️")
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`del_${i}`)
          .setLabel("🗑")
          .setStyle(ButtonStyle.Danger),
      ),
    );
  }

  // Nav row (only if needed)
  const pageCount = Math.ceil(tasks.length / PAGE_SIZE);
  if (pageCount > 1) {
    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("page_prev")
          .setLabel("◀️")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("sel_all")
          .setLabel("✅ All")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("sel_none")
          .setLabel("⬜ None")
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId("page_next")
          .setLabel("▶️")
          .setStyle(ButtonStyle.Secondary),
      ),
    );
  } else if (tasks.length > 0) {
    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("sel_all")
          .setLabel("✅ Select All")
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId("sel_none")
          .setLabel("⬜ Select None")
          .setStyle(ButtonStyle.Secondary),
      ),
    );
  }

  if (tasks.length > 0) {
    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("clear_tasks")
          .setLabel("🗑 Clear All")
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId("back_main")
          .setLabel("🔙 Back to Main")
          .setStyle(ButtonStyle.Secondary),
      ),
    );
  } else {
    rows.push(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("back_main")
          .setLabel("🔙 Back to Main")
          .setStyle(ButtonStyle.Secondary),
      ),
    );
  }
  return rows;
}

function accountButtons(forEdit = false) {
  const row = new ActionRowBuilder();
  for (const a of ALLOWED_ACCOUNTS) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`${forEdit ? "edacc" : "pickacc"}_${a}`)
        .setLabel(`👤 ${a}`)
        .setStyle(ButtonStyle.Primary),
    );
  }
  return [
    row,
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(forEdit ? "back_tasks" : "back_main")
        .setLabel("❌ Cancel")
        .setStyle(ButtonStyle.Secondary),
    ),
  ];
}

function actionsButtons(draft) {
  const row = new ActionRowBuilder();
  for (const a of ALL_ACTIONS) {
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`act_${a}`)
        .setLabel(draft.actions.includes(a) ? `✅ ${a}` : `⬜ ${a}`)
        .setStyle(
          draft.actions.includes(a)
            ? ButtonStyle.Success
            : ButtonStyle.Secondary,
        ),
    );
  }
  return [
    row,
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("act_save")
        .setLabel("💾 Save Task")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId("back_main")
        .setLabel("❌ Cancel")
        .setStyle(ButtonStyle.Secondary),
    ),
  ];
}

function addAnotherButtons() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("menu_addtask")
        .setLabel("➕ Add Another Task")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId("back_main")
        .setLabel("🏠 Done — Back to Main")
        .setStyle(ButtonStyle.Secondary),
    ),
  ];
}

function mainMenuButtons() {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("run_start")
        .setLabel("▶️ Start")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId("run_stop")
        .setLabel("⏸️ Stop")
        .setStyle(ButtonStyle.Danger),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("menu_addtask")
        .setLabel("➕ Add Task")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId("menu_tasks")
        .setLabel("📋 Tasks")
        .setStyle(ButtonStyle.Primary),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("run_status")
        .setLabel("📊 Status")
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId("menu_help")
        .setLabel("❓ Help")
        .setStyle(ButtonStyle.Secondary),
    ),
  ];
}

// Edit menu for a single task (name / account / link / actions)
function editTaskText(t) {
  return (
    `✏️ Edit task\n\n` +
    `🆔 ${t.id || t.account}\n` +
    `👤 ${t.account}\n` +
    `🔗 ${t.end_url}\n` +
    `⚡ ${t.actions?.join(", ")}\n\n` +
    `What do you want to change?`
  );
}

function editTaskButtons(idx) {
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`editi_${idx}`)
        .setLabel("🆔 Name")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`editacc_${idx}`)
        .setLabel("👤 Account")
        .setStyle(ButtonStyle.Primary),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`editl_${idx}`)
        .setLabel("🔗 Link")
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId(`editx_${idx}`)
        .setLabel("⚡ Actions")
        .setStyle(ButtonStyle.Primary),
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId("back_tasks")
        .setLabel("🔙 Back to Tasks")
        .setStyle(ButtonStyle.Secondary),
    ),
  ];
}

function getMainMenu() {
  const status = currentProcess ? "🟢 Running" : "🔴 Not running";
  const toRun = tasks.filter((t) => t.selected === true);
  let msg = `📼 DiscRec Controller\n\n${status}\n📋 ${toRun.length}/${tasks.length} tasks ticked to run\n`;
  tasks.forEach((t, i) => {
    msg += `${t.selected === true ? "✅" : "⬜"} ${i + 1}. ${t.id || t.account} → 👤 ${t.account}\n`;
  });
  msg += `\nWhat do you want to do?`;
  return msg;
}

// ================== PROCESS CONTROL ==================
// Kill orphaned discrec.js runners from earlier runs/restarts.
// Returns true if any orphan was found (and killed).
//
// IMPORTANT: this also kills Chrome afterwards, because all tasks share the
// Account_black Chrome profile — if an old echo-like run's Chrome is still
// open, the next run's puppeteer ATTACHES to that browser instead of opening
// a fresh one, and the old script keeps driving tabs (looks like "I selected
// marvel but echo like started").
function killStaleRunners() {
  if (process.platform !== "win32") {
    try {
      const out = execSync(`pkill -f "node discrec\\.js" 2>/dev/null || true`, {
        stdio: "ignore",
        shell: true,
      });
      try {
        execSync("pkill chrome", { stdio: "ignore" });
      } catch (e) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  let pids = [];
  try {
    // Name filter keeps this from matching/killing this powershell itself
    const out = execSync(
      `powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*discrec.js*' } | Select-Object -ExpandProperty ProcessId"`,
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 15000 },
    );
    pids = out.split(/\s+/).filter(Boolean);
  } catch (e) {
    return false;
  }

  if (pids.length === 0) return false;

  try {
    execSync(`taskkill /F ${pids.map((id) => `/PID ${id}`).join(" ")}`, {
      stdio: "ignore",
    });
  } catch (e) {}

  // Kill the orphan's Chrome too — shared Account_black profile otherwise
  // lets the dead run's browser hijack the new run's windows
  try {
    execSync("taskkill /F /IM chrome.exe", { stdio: "ignore" });
  } catch (e) {}

  console.log(
    `🧹 Killed ${pids.length} orphaned discrec.js runner(s) + their Chrome`,
  );
  return true;
}

function startDiscrec() {
  if (currentProcess) {
    return { success: false, message: "Already running! Use ⏸️ Stop first." };
  }
  if (tasks.length === 0) {
    return {
      success: false,
      message: "No tasks! Use ➕ Add Task before starting.",
    };
  }
  const toRun = tasks.filter((t) => t.selected === true);
  if (toRun.length === 0) {
    return {
      success: false,
      message: "No tasks ticked! Open 📋 Tasks and tick at least one ✅.",
    };
  }

  try {
    // Make sure no orphaned run from before is still going
    killStaleRunners();

    currentProcess = spawn("node", ["discrec.js"], {
      cwd: __dirname,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
      detached: false,
    });
    processStartTime = Date.now();

    currentProcess.stdout.on("data", () => {}); // discrec.js reports to Discord itself

    currentProcess.stderr.on("data", (data) => {
      const output = data.toString();
      if (output.includes("Error") || output.includes("error")) {
        broadcastMessage(`⚠️ Error: ${output.trim().slice(0, 500)}`);
      }
    });

    currentProcess.on("close", (code) => {
      if (currentProcess) {
        currentProcess = null;
        processStartTime = null;
        broadcastMainMenuUpdate();
        broadcastMessage(
          code === 0
            ? `✅ DiscRec finished all tasks!`
            : `⚠️ DiscRec stopped (exit code: ${code})`,
        );
      }
    });

    currentProcess.on("error", () => {
      if (currentProcess) {
        currentProcess = null;
        processStartTime = null;
        broadcastMainMenuUpdate();
        broadcastMessage(`❌ Failed to launch discrec.js`);
      }
    });

    return {
      success: true,
      message:
        `🚀 Started! ${toRun.length} of ${tasks.length} tasks will run (2 at a time).\n\n` +
        toRun.map((t, i) => `${i + 1}. ${taskLabel(t)} → ${t.end_url}`).join("\n"),
    };
  } catch (error) {
    currentProcess = null;
    return { success: false, message: `Failed: ${error.message}` };
  }
}

function stopDiscrec() {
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

    currentProcess = null;
    processStartTime = null;

    return { success: true, message: "Stopped completely!" };
  } catch (error) {
    return { success: false, message: `Failed: ${error.message}` };
  }
}

function formatStatus() {
  if (!currentProcess) {
    return "🔴 Not running.\n\nPress ▶️ Start to begin.";
  }
  const elapsedMs = processStartTime ? Date.now() - processStartTime : 0;
  const mins = Math.floor(elapsedMs / 60000);
  const secs = Math.floor((elapsedMs % 60000) / 1000);
  return (
    `🟢 **Running**\n\n` +
    `⏱ Uptime: ${mins}m ${secs}s\n` +
    `📋 Running: ${tasks.filter((t) => t.selected === true).length}/${tasks.length} tasks\n\n` +
    `📼 Progress reports and the recording video arrive in this channel from discrec.js.`
  );
}

// ================== CHANNEL HELPERS ==================
function broadcastMessage(message) {
  if (!lastChannelId) return;
  client.channels
    .fetch(lastChannelId)
    .then((ch) => ch.send(message))
    .catch((error) => {
      console.error("Broadcast failed:", error.message);
    });
}

function broadcastMainMenuUpdate() {
  if (!lastChannelId) return;
  client.channels
    .fetch(lastChannelId)
    .then((ch) => ch.send({ content: getMainMenu(), components: mainMenuButtons() }))
    .catch(() => {});
}

function isAuthorized(userId) {
  return AUTHORIZED_USER_IDS.includes(String(userId));
}

// ================== DISCORD CLIENT ==================
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

async function sendMainMenu(channel) {
  try {
    await channel.send({ content: getMainMenu(), components: mainMenuButtons() });
  } catch (error) {
    console.error("Send menu error:", error.message);
  }
}

// ---------- commands ----------
client.on(Events.MessageCreate, async (msg) => {
  if (msg.author.bot) return;
  if (!isAuthorized(msg.author.id)) return;

  const content = msg.content || "";
  const state = userStates[msg.author.id];

  // Text input for the add/edit flows (link / name) — no prefix needed
  if (
    state &&
    ["link", "id", "editlink", "editid"].includes(state.step) &&
    !content.startsWith(COMMAND_PREFIX)
  ) {
    lastChannelId = msg.channel.id;
    await handleTextInput(msg, state, content);
    return;
  }

  if (!content.startsWith(COMMAND_PREFIX)) return;
  lastChannelId = msg.channel.id;
  const cmd = content.slice(COMMAND_PREFIX.length).trim().toLowerCase();

  if (cmd === "" || cmd === "menu") {
    delete userStates[msg.author.id];
    await sendMainMenu(msg.channel);
  } else if (cmd === "start") {
    const result = startDiscrec();
    await msg.channel.send(result.message);
    if (result.success) await sendMainMenu(msg.channel);
  } else if (cmd === "stop") {
    const result = stopDiscrec();
    await msg.channel.send(result.message);
    await sendMainMenu(msg.channel);
  } else if (cmd === "status") {
    await msg.channel.send(formatStatus());
  } else if (cmd === "tasks") {
    delete userStates[msg.author.id];
    listPages[msg.author.id] = 0;
    await msg.channel.send({
      content: formatTasks(0),
      components: taskButtons(0),
    });
  } else if (cmd === "cancel") {
    if (userStates[msg.author.id]) {
      delete userStates[msg.author.id];
      await msg.channel.send("❌ Cancelled.");
    } else {
      await msg.channel.send("Nothing to cancel.");
    }
  } else if (cmd === "help") {
    await msg.channel.send(
      `📼 **DiscRec Controller Help**\n\n` +
        `➕ **Add Task** — pick an account (${ALLOWED_ACCOUNTS.join(", ")}), send the tweet link, give it an ID, confirm actions (like/repost/bookmark on by default). Keeps asking until you say Done.\n\n` +
        `📋 **Tasks** — checklist of all saved tasks: ✅/⬜ tick which ones run, ✏️ edit name/account/link/actions, 🗑 delete.\n\n` +
        `▶️ **Start** — runs discrec.js with the ticked tasks (2 at a time).\n` +
        `⏸️ **Stop** — kills the run and Chrome.\n\n` +
        `Commands: \`!dr\` \`!dr start\` \`!dr stop\` \`!dr tasks\` \`!dr status\` \`!dr cancel\` \`!dr help\``,
    );
  }
});

// Shared text-input handling for link / id steps
async function handleTextInput(msg, state, raw) {
  const channel = msg.channel;
  const text = raw.trim();

  if (state.step === "link" || state.step === "editlink") {
    const candidate = text.includes("status/")
      ? text
      : text.replace(/\?[^]*$/, "");
    if (!isValidTweetUrl(candidate)) {
      await channel.send(
        "❌ That doesn't look like a tweet link.\n\nSend something like https://x.com/username/status/1234567890 — `!dr cancel` to abort.",
      );
      return;
    }
    const url = cleanTweetUrl(candidate);

    if (state.step === "editlink") {
      const t = tasks[state.index];
      if (!t) {
        delete userStates[msg.author.id];
        await channel.send("❌ That task no longer exists.");
        return;
      }
      t.end_url = url;
      saveConfig();
      delete userStates[msg.author.id];
      await sendPanel(channel, msg.author.id, {
        content: `✅ Link updated for "${taskLabel(t)}":\n${url}\n\n${editTaskText(t)}`,
        components: editTaskButtons(state.index),
      });
    } else {
      state.end_url = url;
      state.step = "id";
      await sendPanel(channel, msg.author.id, {
        content: `🔗 Link saved: ${url}\n\n🆔 Now give this task an ID (a short name, e.g. "hit 1")`,
        components: cancelRow(),
      });
    }
    return;
  }

  if (state.step === "id" || state.step === "editid") {
    const id = text;
    if (!id || id.length > 50) {
      await channel.send(
        "❌ Send a short name (1–50 characters) — `!dr cancel` to abort.",
      );
      return;
    }

    if (state.step === "editid") {
      const t = tasks[state.index];
      if (!t) {
        delete userStates[msg.author.id];
        await channel.send("❌ That task no longer exists.");
        return;
      }
      t.id = id;
      saveConfig();
      delete userStates[msg.author.id];
      await sendPanel(channel, msg.author.id, {
        content: `✅ Renamed to "${id}"\n\n${editTaskText(t)}`,
        components: editTaskButtons(state.index),
      });
    } else {
      state.id = id;
      state.actions = [...DEFAULT_ACTIONS];
      state.step = "actions";
      await sendPanel(channel, msg.author.id, {
        content: `⚡ Actions for "${id}" (${state.account}):\n\nLike, repost and bookmark are on by default. Tap to toggle, then save:`,
        components: actionsButtons(state),
      });
    }
    return;
  }
}

// ---------- buttons ----------
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isButton()) return;
  const userId = interaction.user.id;
  if (!isAuthorized(userId)) {
    return interaction.reply({
      content: "You're not authorized to use this bot.",
      flags: MessageFlags.Ephemeral,
    });
  }

  const id = interaction.customId;
  lastChannelId = interaction.channelId;

  try {
    // ----- navigation -----
    if (id === "back_main") {
      delete userStates[userId];
      await updatePanel(interaction, userId, {
        content: getMainMenu(),
        components: mainMenuButtons(),
      });
      return;
    }

    if (id === "back_tasks") {
      delete userStates[userId];
      const page = listPages[userId] || 0;
      await updatePanel(interaction, userId, {
        content: formatTasks(page),
        components: taskButtons(page),
      });
      return;
    }

    if (id === "menu_help") {
      await interaction.reply({
        content:
          `📼 **DiscRec**\n\n➕ Add Task → account → link → ID → actions (like/repost/bookmark pre-selected) → save. Repeat until you press Done.\n\n▶️ Start runs discrec.js with the ticked tasks. Recordings and progress reports are posted by discrec.js itself.\n\n✏️ on any task edits its name, account, link or actions.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    if (id === "run_status") {
      await interaction.reply({
        content: formatStatus(),
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    // ----- run controls -----
    if (id === "run_start") {
      const result = startDiscrec();
      await interaction.reply({ content: result.message });
      if (result.success) {
        await interaction.channel.send({
          content: getMainMenu(),
          components: mainMenuButtons(),
        });
      }
      return;
    }

    if (id === "run_stop") {
      const result = stopDiscrec();
      await interaction.reply({ content: result.message });
      await interaction.channel.send({
        content: getMainMenu(),
        components: mainMenuButtons(),
      });
      return;
    }

    // ----- add task flow -----
    if (id === "menu_addtask") {
      delete userStates[userId];
      await replyPanel(interaction, userId, {
        content: `➕ **Add Task**\n\nWhich account should run it?`,
        components: accountButtons(),
      });
      return;
    }

    if (id.startsWith("pickacc_")) {
      const account = id.slice("pickacc_".length);
      if (!ALLOWED_ACCOUNTS.includes(account)) {
        return interaction.reply({
          content: "Not allowed",
          flags: MessageFlags.Ephemeral,
        });
      }
      userStates[userId] = { step: "link", account };
      await updatePanel(interaction, userId, {
        content: `👤 Account: **${account}**\n\n🔗 Now send the tweet link in this channel (e.g. https://x.com/user/status/123...)`,
        components: cancelRow(),
      });
      return;
    }

    if (id.startsWith("act_") && id !== "act_save") {
      const action = id.slice("act_".length);
      const state = userStates[userId];
      if (!state || (state.step !== "actions" && state.step !== "editactions")) {
        return interaction.reply({
          content: "Expired — start again",
          flags: MessageFlags.Ephemeral,
        });
      }
      if (state.actions.includes(action)) {
        state.actions = state.actions.filter((a) => a !== action);
      } else {
        state.actions.push(action);
      }
      await updatePanel(interaction, userId, {
        content: `⚡ Actions for "${state.id}" (${state.account}):\n\nTap to toggle, then save:`,
        components: actionsButtons(state),
      });
      return;
    }

    if (id === "act_save") {
      const state = userStates[userId];
      if (!state || state.actions.length === 0) {
        return interaction.reply({
          content: "Pick at least one action!",
          flags: MessageFlags.Ephemeral,
        });
      }

      // Editing an existing task's actions
      if (state.step === "editactions") {
        const t = tasks[state.index];
        if (!t) {
          return interaction.reply({
            content: "Already gone",
            flags: MessageFlags.Ephemeral,
          });
        }
        t.actions = [...state.actions];
        saveConfig();
        delete userStates[userId];
        await updatePanel(interaction, userId, {
          content: `✅ Actions updated\n\n${editTaskText(t)}`,
          components: editTaskButtons(state.index),
        });
        return;
      }

      if (state.step !== "actions") {
        return interaction.reply({
          content: "Expired — start again",
          flags: MessageFlags.Ephemeral,
        });
      }

      tasks.push({
        id: state.id,
        account: state.account,
        end_url: state.end_url,
        actions: [...state.actions],
        selected: true,
      });
      saveConfig();
      delete userStates[userId];
      await updatePanel(interaction, userId, {
        content:
          `✅ Task added!\n\n🆔 ${state.id}\n👤 ${state.account}\n🔗 ${state.end_url}\n⚡ ${state.actions.join(", ")}\n\nAdd another?`,
        components: addAnotherButtons(),
      });
      return;
    }

    // ----- tasks checklist -----
    if (id === "menu_tasks") {
      delete userStates[userId];
      listPages[userId] = 0;
      await updatePanel(interaction, userId, {
        content: formatTasks(0),
        components: taskButtons(0),
      });
      return;
    }

    if (id === "page_prev" || id === "page_next") {
      const pageCount = Math.max(1, Math.ceil(tasks.length / PAGE_SIZE));
      let page = listPages[userId] || 0;
      page = id === "page_prev" ? page - 1 : page + 1;
      if (page < 0) page = pageCount - 1;
      if (page >= pageCount) page = 0;
      listPages[userId] = page;
      await interaction.update({
        content: formatTasks(page),
        components: taskButtons(page),
      });
      return;
    }

    if (id === "sel_all" || id === "sel_none") {
      const on = id === "sel_all";
      tasks.forEach((t) => (t.selected = on));
      saveConfig();
      const page = listPages[userId] || 0;
      await updatePanel(interaction, userId, {
        content: formatTasks(page),
        components: taskButtons(page),
      });
      return;
    }

    if (id.startsWith("tog_")) {
      const idx = parseInt(id.slice("tog_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        return interaction.reply({
          content: "Already gone",
          flags: MessageFlags.Ephemeral,
        });
      }
      tasks[idx].selected = tasks[idx].selected === false ? true : false;
      saveConfig();
      const page = listPages[userId] || 0;
      await updatePanel(interaction, userId, {
        content: formatTasks(page),
        components: taskButtons(page),
      });
      return;
    }

    if (id.startsWith("del_")) {
      const idx = parseInt(id.slice("del_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        return interaction.reply({
          content: "Already gone",
          flags: MessageFlags.Ephemeral,
        });
      }
      const removed = tasks.splice(idx, 1);
      saveConfig();
      delete userStates[userId];
      const page = Math.min(listPages[userId] || 0, Math.max(0, Math.ceil(tasks.length / PAGE_SIZE) - 1));
      listPages[userId] = page;
      await updatePanel(interaction, userId, {
        content: `🗑 Deleted ${removed[0].id || removed[0].account}\n\n${formatTasks(page)}`,
        components: taskButtons(page),
      });
      return;
    }

    if (id === "clear_tasks") {
      tasks = [];
      saveConfig();
      delete userStates[userId];
      await updatePanel(interaction, userId, {
        content: `🗑 All tasks cleared.\n\n${formatTasks()}`,
        components: taskButtons(0),
      });
      return;
    }

    // ----- edit task menu -----
    if (id.startsWith("editm_")) {
      const idx = parseInt(id.slice("editm_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        return interaction.reply({
          content: "Already gone",
          flags: MessageFlags.Ephemeral,
        });
      }
      delete userStates[userId];
      await updatePanel(interaction, userId, {
        content: editTaskText(tasks[idx]),
        components: editTaskButtons(idx),
      });
      return;
    }

    if (id.startsWith("editi_")) {
      const idx = parseInt(id.slice("editi_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        return interaction.reply({
          content: "Already gone",
          flags: MessageFlags.Ephemeral,
        });
      }
      userStates[userId] = { step: "editid", index: idx };
      await updatePanel(interaction, userId, {
        content: `🆔 New name for "${taskLabel(tasks[idx])}"\n\nCurrent: ${tasks[idx].id || tasks[idx].account}\n\nSend the new name in this channel:`,
        components: backTasksRow(),
      });
      return;
    }

    if (id.startsWith("editacc_")) {
      const idx = parseInt(id.slice("editacc_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        return interaction.reply({
          content: "Already gone",
          flags: MessageFlags.Ephemeral,
        });
      }
      userStates[userId] = { step: "editaccount", index: idx };
      await updatePanel(interaction, userId, {
        content: `👤 New account for "${taskLabel(tasks[idx])}"\n\nCurrent: ${tasks[idx].account}\n\nPick the new account:`,
        components: accountButtons(true),
      });
      return;
    }

    if (id.startsWith("edacc_")) {
      const state = userStates[userId];
      const account = id.slice("edacc_".length);
      if (!state || state.step !== "editaccount") {
        return interaction.reply({
          content: "Expired — start again",
          flags: MessageFlags.Ephemeral,
        });
      }
      if (!ALLOWED_ACCOUNTS.includes(account)) {
        return interaction.reply({
          content: "Not allowed",
          flags: MessageFlags.Ephemeral,
        });
      }
      const t = tasks[state.index];
      if (!t) {
        return interaction.reply({
          content: "Already gone",
          flags: MessageFlags.Ephemeral,
        });
      }
      t.account = account;
      saveConfig();
      delete userStates[userId];
      await updatePanel(interaction, userId, {
        content: `✅ Account set to ${account}\n\n${editTaskText(t)}`,
        components: editTaskButtons(state.index),
      });
      return;
    }

    if (id.startsWith("editl_")) {
      const idx = parseInt(id.slice("editl_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        return interaction.reply({
          content: "Already gone",
          flags: MessageFlags.Ephemeral,
        });
      }
      userStates[userId] = { step: "editlink", index: idx };
      await updatePanel(interaction, userId, {
        content: `🔗 New link for "${taskLabel(tasks[idx])}"\n\nCurrent: ${tasks[idx].end_url}\n\nSend the new tweet link in this channel:`,
        components: backTasksRow(),
      });
      return;
    }

    if (id.startsWith("editx_")) {
      const idx = parseInt(id.slice("editx_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        return interaction.reply({
          content: "Already gone",
          flags: MessageFlags.Ephemeral,
        });
      }
      userStates[userId] = {
        step: "editactions",
        index: idx,
        id: tasks[idx].id || tasks[idx].account,
        account: tasks[idx].account,
        actions: [...(tasks[idx].actions || [])],
      };
      await updatePanel(interaction, userId, {
        content: `⚡ Actions for "${taskLabel(tasks[idx])}":\n\nTap to toggle, then save:`,
        components: actionsButtons(userStates[userId]),
      });
      return;
    }

    await interaction.reply({
      content: "Unknown button",
      flags: MessageFlags.Ephemeral,
    });
  } catch (error) {
    console.error("Interaction error:", error.message);
    try {
      await interaction.reply({
        content: "Error",
        flags: MessageFlags.Ephemeral,
      });
    } catch (e) {}
  }
});

// ================== ERROR HANDLING ==================
client.on(Events.Error, (error) => {
  console.error("Client error:", error.message);
});

// ================== STARTUP ==================
loadConfig();
killStaleRunners(); // clean up orphaned discrec.js from a previous session
console.log("DiscRec Controller ready");
console.log(
  `📋 Loaded ${tasks.length} task(s), ${tasks.filter((t) => t.selected === true).length} ticked to run`,
);

client.login(DISCORD_BOT_TOKEN);

// Graceful shutdown
async function gracefulShutdown() {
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

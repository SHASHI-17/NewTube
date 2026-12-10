import TelegramBot from "node-telegram-bot-api";
import { spawn, execSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

// ES module equivalent of __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ================== CONFIGURATION ==================
const TELEGRAM_BOT_TOKEN = "9191831064:AAG1n4J0NMHk58nMuBiST3m9AqIWISbK8SI";
const AUTHORIZED_CHAT_IDS = [
  "1991164194",
  "8165330408",
  "1956483216",
  "6828846420",
  "6961012476",
];
const CONFIG_FILE = path.join(__dirname, "telerec-config.json");

// Only these accounts can be picked when adding a task
const ALLOWED_ACCOUNTS = ["meera", "ysllexy", "black", "hibye"];

// Default actions for a new task (all on, can be toggled before saving)
const DEFAULT_ACTIONS = ["like", "repost", "bookmark"];
const ALL_ACTIONS = ["like", "repost", "bookmark", "comment"];

// ================== STATE MANAGEMENT ==================
let currentProcess = null;
let processStartTime = null;
let tasks = [];
let userStates = {}; // per-chat add-task flow state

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
    if (!["x.com", "twitter.com", "www.x.com", "www.twitter.com"].includes(u.hostname))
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

// Task list as PLAIN TEXT — tweet links/accounts contain "_" and "*" which
// break Telegram Markdown parsing (400 "can't parse entities")
function taskLabel(t) {
  return `${t.id || t.account} / ${t.account}`;
}

function formatTasks() {
  if (tasks.length === 0) {
    return "📋 No tasks yet.\n\nUse ➕ Add Task to create one.";
  }
  const selectedCount = tasks.filter((t) => t.selected === true).length;
  let msg = `📋 Tasks (${selectedCount}/${tasks.length} selected to run)\n\n`;
  tasks.forEach((t, i) => {
    msg += `${t.selected === true ? "✅" : "⬜"} ${i + 1}. ${t.id || t.account} — 👤 ${t.account}\n`;
    msg += `   ${t.end_url}\n`;
    msg += `   ⚡ ${t.actions?.join(", ")}\n`;
  });
  msg += `\nTap a task to tick/untick it. ▶️ Start runs only the ✅ ones.`;
  return msg;
}

// Checklist keyboard: tick to include in the next run, edit, delete
function tasksKeyboard() {
  const keyboard = tasks.map((t, i) => [
    {
      text: `${t.selected === true ? "✅" : "⬜"} ${i + 1}. ${taskLabel(t)}`,
      callback_data: `tog_${i}`,
    },
    { text: "✏️", callback_data: `editm_${i}` },
    { text: "🗑", callback_data: `del_${i}` },
  ]);
  if (tasks.length > 0) {
    keyboard.push([
      { text: "✅ Select All", callback_data: "sel_all" },
      { text: "⬜ Select None", callback_data: "sel_none" },
    ]);
    keyboard.push([{ text: "🗑 Clear All", callback_data: "clear_tasks" }]);
  }
  keyboard.push([{ text: "🔙 Back to Main", callback_data: "menu_main" }]);
  return { inline_keyboard: keyboard };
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

function editTaskKeyboard(idx) {
  return {
    inline_keyboard: [
      [
        { text: "🆔 Name", callback_data: `editi_${idx}` },
        { text: "👤 Account", callback_data: `editacc_${idx}` },
      ],
      [
        { text: "🔗 Link", callback_data: `editl_${idx}` },
        { text: "⚡ Actions", callback_data: `editx_${idx}` },
      ],
      [{ text: "🔙 Back to Tasks", callback_data: "menu_tasks" }],
    ],
  };
}

function accountKeyboard() {
  return {
    inline_keyboard: [
      ALLOWED_ACCOUNTS.map((a) => ({
        text: `👤 ${a}`,
        callback_data: `pickacc_${a}`,
      })),
      [{ text: "❌ Cancel", callback_data: "menu_main" }],
    ],
  };
}

function actionsKeyboard(draft) {
  const row = ALL_ACTIONS.map((a) => ({
    text: draft.actions.includes(a) ? `✅ ${a}` : `⬜ ${a}`,
    callback_data: `act_${a}`,
  }));
  return {
    inline_keyboard: [
      row,
      [{ text: "💾 Save Task", callback_data: "act_save" }],
      [{ text: "❌ Cancel", callback_data: "menu_main" }],
    ],
  };
}

function addAnotherKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "➕ Add Another Task", callback_data: "addtask" }],
      [{ text: "🏠 Done — Back to Main", callback_data: "menu_main" }],
    ],
  };
}

function mainMenuKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: "▶️ Start", callback_data: "action_start" },
        { text: "⏸️ Stop", callback_data: "action_stop" },
      ],
      [
        { text: "➕ Add Task", callback_data: "addtask" },
        { text: "📋 Tasks", callback_data: "menu_tasks" },
      ],
      [
        { text: "📊 Status", callback_data: "action_status" },
        { text: "❓ Help", callback_data: "menu_help" },
      ],
    ],
  };
}

// Main menu as PLAIN TEXT too — task ids/links can contain Markdown chars
function getMainMenu() {
  const status = currentProcess ? "🟢 Running" : "🔴 Not running";
  const toRun = tasks.filter((t) => t.selected === true);
  let msg = `📼 Telerec Controller\n\n${status}\n📋 ${toRun.length}/${tasks.length} tasks ticked to run\n`;
  tasks.forEach((t, i) => {
    msg += `${t.selected === true ? "✅" : "⬜"} ${i + 1}. ${t.id || t.account} → 👤 ${t.account}\n`;
  });
  msg += `\nWhat do you want to do?`;
  return msg;
}

// ================== PROCESS CONTROL ==================
// Kill orphaned telerec.js runners from earlier runs/restarts. Only matches
// "telerec.js" — the controller itself ("telerec-controller.js") is untouched.
function killStaleRunners() {
  if (process.platform !== "win32") {
    try {
      execSync(`pkill -f "node telerec\\.js" 2>/dev/null || true`, {
        stdio: "ignore",
        shell: true,
      });
    } catch (e) {}
    return;
  }
  try {
    execSync(
      `powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*telerec.js*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"`,
      { stdio: "ignore" },
    );
  } catch (e) {}
}

function startTelerec() {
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

    currentProcess = spawn("node", ["telerec.js"], {
      cwd: __dirname,
      stdio: ["ignore", "pipe", "pipe"],
      shell: false,
      detached: false,
    });
    processStartTime = Date.now();

    currentProcess.stdout.on("data", () => {}); // telerec.js reports via its own Telegram messages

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
            ? `✅ Telerec finished all tasks!`
            : `⚠️ Telerec stopped (exit code: ${code})`,
        );
      }
    });

    currentProcess.on("error", () => {
      if (currentProcess) {
        currentProcess = null;
        processStartTime = null;
        broadcastMainMenuUpdate();
        broadcastMessage(`❌ Failed to launch telerec.js`);
      }
    });

    return {
      success: true,
      message:
        `🚀 Started! ${toRun.length} of ${tasks.length} tasks will run (2 at a time).\n\n` +
        toRun
          .map((t, i) => `${i + 1}. ${taskLabel(t)} → ${t.end_url}`)
          .join("\n"),
    };
  } catch (error) {
    currentProcess = null;
    return { success: false, message: `Failed: ${error.message}` };
  }
}

function stopTelerec() {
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
    `🟢 *Running*\n\n` +
    `⏱ Uptime: ${mins}m ${secs}s\n` +
    `📋 Running: ${tasks.filter((t) => t.selected === true).length}/${tasks.length} tasks\n\n` +
    `📼 Progress reports and the recording video arrive via this bot.`
  );
}

// ================== BROADCAST HELPERS ==================
function broadcastMainMenuUpdate() {
  for (const chatId of AUTHORIZED_CHAT_IDS) {
    bot
      .sendMessage(chatId, getMainMenu(), {
        reply_markup: mainMenuKeyboard(),
      })
      .catch(() => {});
  }
}

function broadcastMessage(message) {
  for (const chatId of AUTHORIZED_CHAT_IDS) {
    bot
      .sendMessage(chatId, message)
      .catch((error) => {
        console.error(`Broadcast to ${chatId} failed:`, error.message);
      });
  }
}

function isAuthorized(chatId) {
  return AUTHORIZED_CHAT_IDS.includes(String(chatId));
}

// ================== BOT ==================
const bot = new TelegramBot(TELEGRAM_BOT_TOKEN, { polling: true });

async function sendMainMenu(chatId) {
  try {
    await bot.sendMessage(chatId, getMainMenu(), {
      reply_markup: mainMenuKeyboard(),
    });
  } catch (error) {
    console.error("Send menu error:", error.message);
  }
}

// ---------- commands ----------
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  if (!isAuthorized(chatId)) {
    return bot.sendMessage(chatId, "You're not authorized to use this bot.");
  }
  delete userStates[chatId];
  await sendMainMenu(chatId);
});

bot.onText(/\/cancel/, async (msg) => {
  const chatId = msg.chat.id;
  if (!isAuthorized(chatId)) return;
  if (userStates[chatId]) {
    delete userStates[chatId];
    await bot.sendMessage(chatId, "❌ Cancelled.");
  } else {
    await bot.sendMessage(chatId, "Nothing to cancel.");
  }
});

bot.onText(/\/help/, async (msg) => {
  const chatId = msg.chat.id;
  if (!isAuthorized(chatId)) {
    return bot.sendMessage(chatId, "You're not authorized to use this bot.");
  }
  await bot.sendMessage(
    chatId,
    `📼 *Telerec Controller Help*\n\n` +
      `➕ *Add Task* — pick an account (${ALLOWED_ACCOUNTS.join(", ")}), send the tweet link, give it an ID, confirm actions (like/repost/bookmark on by default). Keeps asking until you say Done.\n\n` +
      `📋 *Tasks* — checklist of all saved tasks: ✅/⬜ tick which ones run, ✏️ edit name/account/link/actions, 🗑 delete.\n\n` +
      `▶️ *Start* — runs telerec.js with the queued tasks (2 at a time).\n` +
      `⏸️ *Stop* — kills the run and Chrome.\n\n` +
      `/cancel — cancel the current add-task input.`,
    { parse_mode: "Markdown" },
  );
});

// ---------- callback buttons ----------
bot.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  if (!isAuthorized(chatId)) {
    return bot.answerCallbackQuery(query.id, { text: "Not authorized" });
  }

  const msg = query.data;

  try {
    // ----- add task flow -----
    if (msg === "addtask") {
      await bot.answerCallbackQuery(query.id);
      delete userStates[chatId];
      await bot.sendMessage(
        chatId,
        `➕ *Add Task*\n\nWhich account should run it?`,
        { parse_mode: "Markdown", reply_markup: accountKeyboard() },
      );
      return;
    }

    if (msg.startsWith("pickacc_")) {
      const account = msg.slice("pickacc_".length);
      if (!ALLOWED_ACCOUNTS.includes(account)) {
        await bot.answerCallbackQuery(query.id, { text: "Not allowed" });
        return;
      }
      await bot.answerCallbackQuery(query.id, { text: `👤 ${account}` });
      userStates[chatId] = { step: "link", account };
      await bot.sendMessage(
        chatId,
        `👤 Account: *${account}*\n\n🔗 Now send the tweet link (e.g. https://x.com/user/status/123...)`,
        {
          parse_mode: "Markdown",
          reply_markup: {
            inline_keyboard: [
              [{ text: "🏠 Cancel — Main Menu", callback_data: "menu_main" }],
            ],
          },
        },
      );
      return;
    }

    if (msg.startsWith("act_") && msg !== "act_save") {
      const action = msg.slice("act_".length);
      const state = userStates[chatId];
      if (
        !state ||
        (state.step !== "actions" && state.step !== "editactions")
      ) {
        await bot.answerCallbackQuery(query.id, { text: "Expired — start again" });
        return;
      }
      if (state.actions.includes(action)) {
        state.actions = state.actions.filter((a) => a !== action);
      } else {
        state.actions.push(action);
      }
      await bot.answerCallbackQuery(query.id);
      try {
        await bot.editMessageText(
          `⚡ Actions for "${state.id}" (${state.account}):\n\nTap to toggle, then save:`,
          {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: actionsKeyboard(state),
          },
        );
      } catch (e) {}
      return;
    }

    if (msg === "act_save") {
      const state = userStates[chatId];
      if (!state || state.actions.length === 0) {
        await bot.answerCallbackQuery(query.id, {
          text: "Pick at least one action!",
        });
        return;
      }

      // Editing an existing task's actions
      if (state.step === "editactions") {
        const t = tasks[state.index];
        if (!t) {
          await bot.answerCallbackQuery(query.id, { text: "Already gone" });
          return;
        }
        t.actions = [...state.actions];
        saveConfig();
        delete userStates[chatId];
        await bot.answerCallbackQuery(query.id, { text: "⚡ Actions updated!" });
        await bot.sendMessage(chatId, editTaskText(t), {
          reply_markup: editTaskKeyboard(state.index),
        });
        return;
      }

      if (state.step !== "actions") {
        await bot.answerCallbackQuery(query.id, { text: "Expired — start again" });
        return;
      }
      tasks.push({
        id: state.id,
        account: state.account,
        end_url: state.end_url,
        actions: [...state.actions],
        selected: true,
      });
      saveConfig();
      delete userStates[chatId];
      await bot.answerCallbackQuery(query.id, { text: "💾 Task saved!" });
      await bot.sendMessage(
        chatId,
        `✅ Task added!\n\n🆔 ${state.id}\n👤 ${state.account}\n🔗 ${state.end_url}\n⚡ ${state.actions.join(", ")}\n\nAdd another?`,
        { reply_markup: addAnotherKeyboard() },
      );
      return;
    }

    // ----- tasks checklist -----
    if (msg.startsWith("tog_")) {
      const idx = parseInt(msg.slice("tog_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        await bot.answerCallbackQuery(query.id, { text: "Already gone" });
        return;
      }
      tasks[idx].selected = tasks[idx].selected === false ? true : false;
      saveConfig();
      await bot.answerCallbackQuery(query.id, {
        text: `${tasks[idx].selected === false ? "⬜ Won't run" : "✅ Will run"}: ${taskLabel(tasks[idx])}`,
      });
      try {
        await bot.editMessageText(formatTasks(), {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: tasksKeyboard(),
        });
      } catch (e) {}
      return;
    }

    if (msg === "sel_all" || msg === "sel_none") {
      const on = msg === "sel_all";
      tasks.forEach((t) => (t.selected = on));
      saveConfig();
      await bot.answerCallbackQuery(query.id, {
        text: on ? "✅ All will run" : "⬜ None will run",
      });
      try {
        await bot.editMessageText(formatTasks(), {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: tasksKeyboard(),
        });
      } catch (e) {}
      return;
    }

    if (msg.startsWith("editl_")) {
      const idx = parseInt(msg.slice("editl_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        await bot.answerCallbackQuery(query.id, { text: "Already gone" });
        return;
      }
      await bot.answerCallbackQuery(query.id);
      userStates[chatId] = { step: "editlink", index: idx };
      await bot.sendMessage(
        chatId,
        `🔗 New link for "${taskLabel(tasks[idx])}"\n\nCurrent: ${tasks[idx].end_url}\n\nSend the new tweet link:`,
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: "🔙 Back to Tasks", callback_data: "menu_tasks" }],
            ],
          },
        },
      );
      return;
    }

    // ----- edit task menu -----
    if (msg.startsWith("editm_")) {
      const idx = parseInt(msg.slice("editm_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        await bot.answerCallbackQuery(query.id, { text: "Already gone" });
        return;
      }
      await bot.answerCallbackQuery(query.id);
      delete userStates[chatId];
      await bot.sendMessage(chatId, editTaskText(tasks[idx]), {
        reply_markup: editTaskKeyboard(idx),
      });
      return;
    }

    if (msg.startsWith("editi_")) {
      const idx = parseInt(msg.slice("editi_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        await bot.answerCallbackQuery(query.id, { text: "Already gone" });
        return;
      }
      await bot.answerCallbackQuery(query.id);
      userStates[chatId] = { step: "editid", index: idx };
      await bot.sendMessage(
        chatId,
        `🆔 New name for "${taskLabel(tasks[idx])}"\n\nCurrent: ${tasks[idx].id || tasks[idx].account}\n\nSend the new name:`,
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: "🔙 Back to Tasks", callback_data: "menu_tasks" }],
            ],
          },
        },
      );
      return;
    }

    if (msg.startsWith("editacc_")) {
      const idx = parseInt(msg.slice("editacc_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        await bot.answerCallbackQuery(query.id, { text: "Already gone" });
        return;
      }
      await bot.answerCallbackQuery(query.id);
      userStates[chatId] = { step: "editaccount", index: idx };
      await bot.sendMessage(
        chatId,
        `👤 New account for "${taskLabel(tasks[idx])}"\n\nCurrent: ${tasks[idx].account}\n\nPick the new account:`,
        {
          reply_markup: {
            inline_keyboard: [
              ALLOWED_ACCOUNTS.map((a) => ({
                text: a === tasks[idx].account ? `◉ ${a}` : `👤 ${a}`,
                callback_data: `edacc_${a}`,
              })),
              [{ text: "🔙 Back to Tasks", callback_data: "menu_tasks" }],
            ],
          },
        },
      );
      return;
    }

    if (msg.startsWith("edacc_")) {
      const state = userStates[chatId];
      const account = msg.slice("edacc_".length);
      if (!state || state.step !== "editaccount") {
        await bot.answerCallbackQuery(query.id, { text: "Expired — start again" });
        return;
      }
      if (!ALLOWED_ACCOUNTS.includes(account)) {
        await bot.answerCallbackQuery(query.id, { text: "Not allowed" });
        return;
      }
      const t = tasks[state.index];
      if (!t) {
        await bot.answerCallbackQuery(query.id, { text: "Already gone" });
        return;
      }
      t.account = account;
      saveConfig();
      delete userStates[chatId];
      await bot.answerCallbackQuery(query.id, { text: `👤 Account set to ${account}` });
      await bot.sendMessage(chatId, editTaskText(t), {
        reply_markup: editTaskKeyboard(state.index),
      });
      return;
    }

    if (msg.startsWith("editx_")) {
      const idx = parseInt(msg.slice("editx_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        await bot.answerCallbackQuery(query.id, { text: "Already gone" });
        return;
      }
      await bot.answerCallbackQuery(query.id);
      userStates[chatId] = {
        step: "editactions",
        index: idx,
        id: tasks[idx].id || tasks[idx].account,
        account: tasks[idx].account,
        actions: [...(tasks[idx].actions || [])],
      };
      await bot.sendMessage(
        chatId,
        `⚡ Actions for "${taskLabel(tasks[idx])}":\n\nTap to toggle, then save:`,
        { reply_markup: actionsKeyboard(userStates[chatId]) },
      );
      return;
    }

    // ----- tasks menu -----
    if (msg === "menu_tasks") {
      await bot.answerCallbackQuery(query.id);
      delete userStates[chatId];
      await bot.sendMessage(chatId, formatTasks(), {
        reply_markup: tasksKeyboard(),
      });
      return;
    }

    if (msg.startsWith("del_")) {
      const idx = parseInt(msg.slice("del_".length), 10);
      if (isNaN(idx) || !tasks[idx]) {
        await bot.answerCallbackQuery(query.id, { text: "Already gone" });
        return;
      }
      const removed = tasks.splice(idx, 1);
      saveConfig();
      await bot.answerCallbackQuery(query.id, {
        text: `🗑 Deleted ${removed[0].id || removed[0].account}`,
      });
      try {
        await bot.editMessageText(formatTasks(), {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: tasksKeyboard(),
        });
      } catch (e) {}
      return;
    }

    if (msg === "clear_tasks") {
      await bot.answerCallbackQuery(query.id);
      await bot.sendMessage(
        chatId,
        `Delete all ${tasks.length} tasks? Are you sure?`,
        {
          reply_markup: {
            inline_keyboard: [
              [
                {
                  text: "⚠️ Yes, clear all",
                  callback_data: "clear_tasks_confirm",
                },
                { text: "No", callback_data: "menu_tasks" },
              ],
            ],
          },
        },
      );
      return;
    }

    if (msg === "clear_tasks_confirm") {
      tasks = [];
      saveConfig();
      await bot.answerCallbackQuery(query.id, { text: "🗑 All cleared" });
      try {
        await bot.editMessageText(formatTasks(), {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: tasksKeyboard(),
        });
      } catch (e) {}
      return;
    }

    // ----- run controls -----
    if (msg === "action_start") {
      await bot.answerCallbackQuery(query.id);
      const result = startTelerec();
      await bot.sendMessage(chatId, result.message);
      if (result.success) {
        try {
          await bot.editMessageText(getMainMenu(), {
            chat_id: chatId,
            message_id: query.message.message_id,
            reply_markup: mainMenuKeyboard(),
          });
        } catch (e) {}
      }
      return;
    }

    if (msg === "action_stop") {
      await bot.answerCallbackQuery(query.id);
      const result = stopTelerec();
      await bot.sendMessage(chatId, result.message);
      try {
        await bot.editMessageText(getMainMenu(), {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: mainMenuKeyboard(),
        });
      } catch (e) {}
      return;
    }

    if (msg === "action_status") {
      await bot.answerCallbackQuery(query.id);
      await bot.sendMessage(chatId, formatStatus(), {
        parse_mode: "Markdown",
      });
      return;
    }

    if (msg === "menu_help") {
      await bot.answerCallbackQuery(query.id);
      await bot.sendMessage(
        chatId,
        `📼 *Telerec*\n\n➕ Add Task → account → link → ID → actions (like/repost/bookmark pre-selected) → save. Repeat until you press Done.\n\n▶️ Start runs telerec.js with the queued tasks. Recordings and progress reports are sent to this chat by telerec.js itself.`,
        { parse_mode: "Markdown" },
      );
      return;
    }

    if (msg === "menu_main") {
      await bot.answerCallbackQuery(query.id);
      delete userStates[chatId];
      try {
        await bot.editMessageText(getMainMenu(), {
          chat_id: chatId,
          message_id: query.message.message_id,
          reply_markup: mainMenuKeyboard(),
        });
      } catch (e) {
        await sendMainMenu(chatId);
      }
      return;
    }

    await bot.answerCallbackQuery(query.id);
  } catch (error) {
    console.error("Callback error:", error.message);
    try {
      await bot.answerCallbackQuery(query.id, { text: "Error" });
    } catch (e) {}
  }
});

// ---------- text input (link / id steps) ----------
bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  if (!isAuthorized(chatId)) return;
  if (!msg.text || msg.text.startsWith("/")) return;

  const state = userStates[chatId];
  if (!state) return; // no active input flow

  try {
    if (state.step === "editlink") {
      const raw = msg.text.trim();
      const candidate = raw.includes("status/")
        ? raw
        : raw.replace(/\?[^]*$/, "");
      if (!isValidTweetUrl(candidate)) {
        await bot.sendMessage(
          chatId,
          "❌ That doesn't look like a tweet link.\n\nSend something like https://x.com/username/status/1234567890 — /cancel to abort.",
        );
        return;
      }
      const idx = state.index;
      if (!tasks[idx]) {
        delete userStates[chatId];
        await bot.sendMessage(chatId, "❌ That task no longer exists.");
        return;
      }
      tasks[idx].end_url = cleanTweetUrl(candidate);
      saveConfig();
      delete userStates[chatId];
      await bot.sendMessage(
        chatId,
        `✅ Link updated for "${taskLabel(tasks[idx])}":\n${tasks[idx].end_url}`,
      );
      await bot.sendMessage(chatId, editTaskText(tasks[idx]), {
        reply_markup: editTaskKeyboard(idx),
      });
      return;
    }

    if (state.step === "editid") {
      const id = msg.text.trim();
      if (!id || id.length > 50) {
        await bot.sendMessage(
          chatId,
          "❌ Send a short name (1–50 characters) — /cancel to abort.",
        );
        return;
      }
      const idx = state.index;
      if (!tasks[idx]) {
        delete userStates[chatId];
        await bot.sendMessage(chatId, "❌ That task no longer exists.");
        return;
      }
      tasks[idx].id = id;
      saveConfig();
      delete userStates[chatId];
      await bot.sendMessage(chatId, `✅ Renamed to "${id}"`);
      await bot.sendMessage(chatId, editTaskText(tasks[idx]), {
        reply_markup: editTaskKeyboard(idx),
      });
      return;
    }

    if (state.step === "link") {
      const raw = msg.text.trim();
      const candidate = raw.includes("status/")
        ? raw
        : raw.replace(/\?[^]*$/, "");
      if (!isValidTweetUrl(candidate)) {
        await bot.sendMessage(
          chatId,
          "❌ That doesn't look like a tweet link.\n\nSend something like https://x.com/username/status/1234567890 — /cancel to abort.",
        );
        return;
      }
      state.end_url = cleanTweetUrl(candidate);
      state.step = "id";
      await bot.sendMessage(
        chatId,
        `🔗 Link saved: ${state.end_url}\n\n🆔 Now give this task an ID (a short name, e.g. "hit 1")`,
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: "🏠 Cancel — Main Menu", callback_data: "menu_main" }],
            ],
          },
        },
      );
      return;
    }

    if (state.step === "id") {
      const id = msg.text.trim();
      if (!id || id.length > 50) {
        await bot.sendMessage(
          chatId,
          "❌ Send a short name (1–50 characters) for this task.",
        );
        return;
      }
      state.id = id;
      state.actions = [...DEFAULT_ACTIONS];
      state.step = "actions";
      await bot.sendMessage(
        chatId,
        `⚡ Actions for "${id}" (${state.account}):\n\nLike, repost and bookmark are on by default. Tap to toggle, then save:`,
        { reply_markup: actionsKeyboard(state) },
      );
      return;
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
killStaleRunners(); // clean up orphaned telerec.js from a previous session
console.log("Telerec Controller ready");
console.log(
  `📋 Loaded ${tasks.length} task(s), ${tasks.filter((t) => t.selected === true).length} ticked to run`,
);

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
    bot.stopPolling();
  } catch (e) {}
  process.exit(0);
}

process.on("SIGINT", () => gracefulShutdown());
process.on("SIGTERM", () => gracefulShutdown());
process.on("SIGHUP", () => gracefulShutdown());

if (process.platform === "win32") {
  process.on("SIGBREAK", () => gracefulShutdown());
}

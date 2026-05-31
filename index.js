require("dotenv").config();
const TelegramBot = require("node-telegram-bot-api");
const fs = require("fs");
const path = require("path");

const TOKEN = process.env.TELEGRAM_TOKEN;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;

const MODEL = "openai/gpt-4o-mini";

// ─── Admin ID ────────────────────────────────────────────────────────────────
const ADMIN_ID =1471924989; // <-- O'z admin ID raqamingizni shu yerga kiriting

const bot = new TelegramBot(TOKEN, { polling: true });

// ─── JSON Storage ─────────────────────────────────────────────────────────────
const DATA_FILE = path.join(__dirname, "data.json");

function loadData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const empty = { users: {}, stats: { totalRequests: 0, features: {} } };
      fs.writeFileSync(DATA_FILE, JSON.stringify(empty, null, 2));
      return empty;
    }
    return JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));
  } catch (e) {
    console.error("Data o'qish xatoligi:", e.message);
    return { users: {}, stats: { totalRequests: 0, features: {} } };
  }
}

function saveData(data) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
  } catch (e) {
    console.error("Data saqlash xatoligi:", e.message);
  }
}

function saveUser(msg, extra = {}) {
  const data = loadData();
  const chatId = String(msg.chat.id);
  const now = new Date().toISOString();
  const today = now.split("T")[0];

  if (!data.users[chatId]) {
    data.users[chatId] = {
      id: msg.chat.id,
      firstName: msg.from.first_name || "",
      lastName: msg.from.last_name || "",
      username: msg.from.username || "",
      joinedAt: now,
      lastActive: now,
      activeDate: today,
      nisha: null,
      platform: null,
      requestCount: 0,
    };
  } else {
    data.users[chatId].lastActive = now;
    data.users[chatId].activeDate = today;
    data.users[chatId].firstName = msg.from.first_name || data.users[chatId].firstName;
  }

  if (extra.nisha) data.users[chatId].nisha = extra.nisha;
  if (extra.platform) data.users[chatId].platform = extra.platform;

  saveData(data);
  return data.users[chatId];
}

function trackRequest(chatId, feature) {
  const data = loadData();
  const id = String(chatId);
  if (data.users[id]) {
    data.users[id].requestCount = (data.users[id].requestCount || 0) + 1;
  }
  data.stats.totalRequests = (data.stats.totalRequests || 0) + 1;
  if (feature) {
    data.stats.features[feature] = (data.stats.features[feature] || 0) + 1;
  }
  saveData(data);
}

function getUserProfile(chatId) {
  const data = loadData();
  return data.users[String(chatId)] || null;
}

// ─── State Management ─────────────────────────────────────────────────────────
const userStates = new Map();

function getState(chatId) {
  return userStates.get(chatId) || null;
}

function setState(chatId, state) {
  userStates.set(chatId, state);
}

function clearState(chatId) {
  userStates.delete(chatId);
}

// ─── OpenRouter API ───────────────────────────────────────────────────────────
async function askAI(systemPrompt, userPrompt) {
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://postifly.ai",
      "X-Title": "Postifly AI",
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 2000,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`OpenRouter xatosi: ${response.status} - ${err}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ─── Main Menu ────────────────────────────────────────────────────────────────
const MAIN_MENU = {
  reply_markup: {
    keyboard: [
      ["🚀 Kontent yaratish", "🎬 Reel / Video"],
      ["📅 Kontent kalendar", "🔥 Viral g'oyalar"],
      ["📈 SMM Audit", "🎯 Marketing strategiya"],
      ["💡 Bugun nima joylasam?", "📖 Story g'oyalari"],
      ["✍️ Post matni yozish", "#️⃣ Hashtag tanlash"],
      ["💰 Savdoni oshirish", "🔍 Raqiblarni tahlil"],
    ],
    resize_keyboard: true,
    persistent: true,
  },
};

function mainMenuText(name) {
  return (
    `👋 Salom, ${name}!\n\n` +
    `🤖 Postifly AI — sizning shaxsiy SMM menejeringiz.\n\n` +
    `Quyidagi xizmatlardan birini tanlang:`
  );
}

// ─── Platform keyboard ────────────────────────────────────────────────────────
const PLATFORM_KEYBOARD = {
  reply_markup: {
    keyboard: [
      ["📸 Instagram", "🎵 TikTok"],
      ["✈️ Telegram", "▶️ YouTube"],
      ["🔙 Orqaga"],
    ],
    resize_keyboard: true,
  },
};

const DURATION_KEYBOARD = {
  reply_markup: {
    keyboard: [["📆 7 kun", "📅 30 kun"], ["🔙 Orqaga"]],
    resize_keyboard: true,
  },
};

const POST_STYLE_KEYBOARD = {
  reply_markup: {
    keyboard: [
      ["💸 Sotuv uslubi", "🤝 Ishonch uslubi"],
      ["🎯 Qiziqtirish uslubi", "⚡ Qisqa uslub"],
      ["📜 Uzun uslub"],
      ["🔙 Orqaga"],
    ],
    resize_keyboard: true,
  },
};

// ─── Loading message ──────────────────────────────────────────────────────────
async function sendLoading(chatId) {
  return await bot.sendMessage(chatId, "⏳ AI javob tayyorlamoqda, kuting...");
}

async function deleteMessage(chatId, messageId) {
  try {
    await bot.deleteMessage(chatId, messageId);
  } catch (_) {}
}

// ─── Admin Panel ──────────────────────────────────────────────────────────────
const ADMIN_MENU = {
  reply_markup: {
    keyboard: [
      ["👥 Foydalanuvchilar", "📊 Statistika"],
      ["📢 Xabar yuborish", "📈 Faollik"],
      ["⚙️ Sozlamalar", "🔙 Orqaga"],
    ],
    resize_keyboard: true,
  },
};

bot.onText(/\/admin/, async (msg) => {
  const chatId = msg.chat.id;
  if (chatId !== ADMIN_ID) {
    await bot.sendMessage(chatId, "❌ Sizda admin huquqi yo'q.");
    return;
  }
  clearState(chatId);
  setState(chatId, { feature: "admin", step: "menu" });
  await bot.sendMessage(chatId, "🛠 Admin Panel\n\nXizmatni tanlang:", {
       ...ADMIN_MENU,
  });
});

async function handleAdmin(chatId, text, state, msg) {
  if (chatId !== ADMIN_ID) return;

  // ── Foydalanuvchilar ro'yxati ──
  if (text === "👥 Foydalanuvchilar") {
    const data = loadData();
    const users = Object.values(data.users);
    if (users.length === 0) {
      await bot.sendMessage(chatId, "📭 Hozircha foydalanuvchilar yo'q.", ADMIN_MENU);
      return;
    }
    let list = `👥 Foydalanuvchilar ro'yxati (${users.length} ta)\n\n`;
    users.slice(0, 50).forEach((u, i) => {
      const name = [u.firstName, u.lastName].filter(Boolean).join(" ") || "Nomsiz";
      const uname = u.username ? `@${u.username}` : "—";
      list += `${i + 1}. ${name} | ${uname} | So'rovlar: ${u.requestCount || 0}\n`;
    });
    if (users.length > 50) list += `\n...va yana ${users.length - 50} ta foydalanuvchi`;
    await bot.sendMessage(chatId, list, { ...ADMIN_MENU });
    return;
  }

  // ── Statistika ──
  if (text === "📊 Statistika") {
    const data = loadData();
    const users = Object.values(data.users);
    const today = new Date().toISOString().split("T")[0];
    const todayUsers = users.filter((u) => u.activeDate === today).length;
    const stats = data.stats || {};
    const features = stats.features || {};

    const sortedFeatures = Object.entries(features)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([k, v]) => `• ${k}: ${v} ta`)
      .join("\n");

    const message =
      `📊 *Bot Statistikasi*\n\n` +
      `👥 Jami foydalanuvchilar: *${users.length}*\n` +
      `📅 Bugungi faol: *${todayUsers}*\n` +
      `🤖 Jami AI so'rovlar: *${stats.totalRequests || 0}*\n\n` +
      `📈 *Eng ko'p ishlatiladigan funksiyalar:*\n${sortedFeatures || "Hali ma'lumot yo'q"}`;

    await bot.sendMessage(chatId, message, { parse_mode: "Markdown", ...ADMIN_MENU });
    return;
  }

  // ── Faollik ──
  if (text === "📈 Faollik") {
    const data = loadData();
    const users = Object.values(data.users);
    const today = new Date().toISOString().split("T")[0];

    const last7days = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      last7days[d.toISOString().split("T")[0]] = 0;
    }
    users.forEach((u) => {
      const d = (u.lastActive || "").split("T")[0];
      if (last7days[d] !== undefined) last7days[d]++;
    });

    let faollik = `📈 *So'nggi 7 kunlik faollik*\n\n`;
    Object.entries(last7days).forEach(([date, count]) => {
      const bar = "█".repeat(Math.min(count, 20));
      faollik += `${date}: ${bar} (${count})\n`;
    });

    await bot.sendMessage(chatId, faollik, {  ...ADMIN_MENU });
    return;
  }

  // ── Xabar yuborish ──
  if (text === "📢 Xabar yuborish") {
    setState(chatId, { feature: "admin", step: "broadcast" });
    await bot.sendMessage(
      chatId,
      "📢 Barcha foydalanuvchilarga yubormoqchi bo'lgan xabarni yozing:\n\n(Bekor qilish uchun 🔙 Orqaga)",
      {
        reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true },
      }
    );
    return;
  }

  if (state.step === "broadcast") {
    const data = loadData();
    const users = Object.values(data.users);
    let sent = 0, failed = 0;

    const statusMsg = await bot.sendMessage(chatId, `📤 Yuborilmoqda... (0/${users.length})`);

    for (const user of users) {
      try {
        await bot.sendMessage(user.id, `📢 Postifly AI dan xabar:\n\n${text}`);
        sent++;
      } catch (_) {
        failed++;
      }
      if ((sent + failed) % 10 === 0) {
        try {
          await bot.editMessageText(
            `📤 Yuborilmoqda... (${sent + failed}/${users.length})`,
            { chat_id: chatId, message_id: statusMsg.message_id }
          );
        } catch (_) {}
      }
      await new Promise((r) => setTimeout(r, 50));
    }

    await bot.sendMessage(
      chatId,
      `✅ Xabar yuborildi!\n\n✔️ Muvaffaqiyatli: ${sent}\n❌ Yuborilmadi: ${failed}`,
      { ...ADMIN_MENU }
    );
    setState(chatId, { feature: "admin", step: "menu" });
    return;
  }

  // ── Sozlamalar ──
  if (text === "⚙️ Sozlamalar") {
    await bot.sendMessage(
      chatId,
      `⚙️ Sozlamalar\n\n🤖 Model: ${MODEL}\n📁 Data fayl: data.json\n👤 Admin ID: ${ADMIN_ID}`,
      { ...ADMIN_MENU }
    );
    return;
  }

  // fallback
  await bot.sendMessage(chatId, "Admin menyusidan tanlang:", ADMIN_MENU);
}

// ─── /start ───────────────────────────────────────────────────────────────────
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  clearState(chatId);
  saveUser(msg);
  const name = msg.from.first_name || "Do'st";
  await bot.sendMessage(chatId, mainMenuText(name), {
    ...MAIN_MENU,
  });
});

// ─── Main message router ──────────────────────────────────────────────────────
bot.on("message", async (msg) => {
  if (!msg.text) return;
  const chatId = msg.chat.id;
  const text = msg.text.trim();
  const state = getState(chatId);

  if (text === "/start") return;
  if (text === "/admin") return;

  saveUser(msg);

  // ── Orqaga / Back ──
  if (text === "🔙 Orqaga") {
    clearState(chatId);
    const name = msg.from.first_name || "Do'st";
    await bot.sendMessage(chatId, mainMenuText(name), {
      parse_mode: "Markdown",
      ...MAIN_MENU,
    });
    return;
  }

  // ── Admin panel state ──
  if (state && state.feature === "admin") {
    await handleAdmin(chatId, text, state, msg);
    return;
  }

  // ── No active state: main menu ──
  if (!state) {
    switch (text) {
      // ── MAVJUD FUNKSIYALAR ──
      case "🚀 Kontent yaratish":
        setState(chatId, { feature: "content", step: "nisha" });
        await bot.sendMessage(
          chatId,
          "🚀 Kontent yaratish\n\n1️⃣ Biznesingiz yoki nichangizni yozing.\n\nMisol: Uy jihozlari do'koni, Fitnes klub, Shirinliklar kafesi...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      case "🎬 Reel / Video":
        setState(chatId, { feature: "reel", step: "nisha" });
        await bot.sendMessage(
          chatId,
          "🎬 Reel / Video ssenariy\n\n1️⃣ Nichangizni yozing.\n\nMisol: Salomatlik va fitnes, Onlayn kurslar, Go'zallik saloni...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      case "📅 Kontent kalendar":
        setState(chatId, { feature: "calendar", step: "nisha" });
        await bot.sendMessage(
          chatId,
          "📅 Kontent kalendar\n\n1️⃣ Biznesingiz yoki nichangizni yozing.\n\nMisol: Restoran, IT kompaniya, Kiyim do'koni...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      case "🔥 Viral g'oyalar":
        setState(chatId, { feature: "viral", step: "nisha" });
        await bot.sendMessage(
          chatId,
          "🔥 Viral g'oyalar\n\n1️⃣ Nichangizni yozing — men sizga 20 ta Reel va 20 ta post g'oyasini beraman!\n\nMisol: Milliy taomlar, Travel, Motivatsiya...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      case "📈 SMM Audit":
        setState(chatId, { feature: "audit", step: "biznes" });
        await bot.sendMessage(
          chatId,
          "📈 SMM Audit\n\n1️⃣ Biznes turingizni yozing.\n\nMisol: Uy dekoratsiyasi do'koni, Ingliz tili kursi, Fitnes markaz...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      case "🎯 Marketing strategiya":
        setState(chatId, { feature: "marketing", step: "biznes" });
        await bot.sendMessage(
          chatId,
          "🎯 Marketing strategiya\n\n1️⃣ Biznes turingizni yozing.\n\nMisol: Onlayn savdo, Stomatologiya klinikasi, Bolalar o'yinchoqlari...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      // ── YANGI FUNKSIYALAR ──
      case "💡 Bugun nima joylasam?":
        await handleTodayIdea(chatId, msg);
        break;

      case "📖 Story g'oyalari":
        setState(chatId, { feature: "story", step: "nisha" });
        await bot.sendMessage(
          chatId,
          "📖 Story g'oyalari\n\n1️⃣ Biznesingiz yoki nichangizni yozing.\n\nMisol: Kafe, Kiyim brendi, Fitnes...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      case "✍️ Post matni yozish":
        setState(chatId, { feature: "postwrite", step: "nisha" });
        await bot.sendMessage(
          chatId,
          "✍️ Post matni yozish\n\n1️⃣ Biznesingiz yoki mavzuingizni yozing.\n\nMisol: Yangi mahsulot taqdimoti, Chegirmalar, Mijoz sharhlari...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      case "#️⃣ Hashtag tanlash":
        setState(chatId, { feature: "hashtag", step: "nisha" });
        await bot.sendMessage(
          chatId,
          "#️⃣ Hashtag tanlash\n\n1️⃣ Yo'nalishingiz yoki nichingizni yozing.\n\nMisol: Go'zallik saloni, Restoranlar, Onlayn ta'lim...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      case "💰 Savdoni oshirish":
        setState(chatId, { feature: "sales", step: "product" });
        await bot.sendMessage(
          chatId,
          "💰 Savdoni oshirish\n\n1️⃣ Mahsulot yoki xizmatingizni yozing.\n\nMisol: Ingliz tili kursi, Erkaklar kiyimi, Massaj xizmati...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      case "🔍 Raqiblarni tahlil":
        setState(chatId, { feature: "competitor", step: "info" });
        await bot.sendMessage(
          chatId,
          "🔍 Raqiblarni tahlil qilish\n\n1️⃣ Raqib sahifasi yoki raqib tavsifini yozing.\n\nMisol: @raqib_kafe — Toshkentdagi kafe, ko'p reels qiladi, narxi arzon...",
          { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
        );
        break;

      default:
        await bot.sendMessage(chatId, "Iltimos, quyidagi menyudan birini tanlang 👇", MAIN_MENU);
    }
    return;
  }

  // ── Active state: step machine ──
  await handleStep(chatId, text, state, msg);
});

// ─── Bugun nima joylasam? ─────────────────────────────────────────────────────
async function handleTodayIdea(chatId, msg) {
  const profile = getUserProfile(chatId);
  const nisha = profile && profile.nisha ? profile.nisha : null;
  const platform = profile && profile.platform ? profile.platform : null;

  if (!nisha || !platform) {
    setState(chatId, { feature: "todayidea", step: "nisha" });
    await bot.sendMessage(
      chatId,
      "💡 Bugun nima joylasam?\n\nSizni birinchi marta ko'ryapman! Avval bir oz tanishib olaylik.\n\n1️⃣ Biznesingiz yoki nichingizni yozing:",
      { reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
    );
    return;
  }

  const loading = await sendLoading(chatId);
  trackRequest(chatId, "bugun_nima_joylasam");

  const systemPrompt = `Siz professional SMM mutaxassisisiz. O'zbek tilida qisqa, aniq va amaliy tavsiyalar bering.`;
  const userPrompt = `Bugun ${platform} da nima joylash kerakligi haqida tavsiya ber:

Yo'nalish/Nisha: ${nisha}
Platforma: ${platform}
Bugungi kun: ${new Date().toLocaleDateString("uz-UZ", { weekday: "long", day: "numeric", month: "long" })}

Quyidagi formatda ber:

📅 BUGUNGI TAVSIYA:
[Bugun nima joylash kerakligi va sababi]

💡 3 TA G'OYA:
1. [G'oya va qisqa izoh]
2. [G'oya va qisqa izoh]
3. [G'oya va qisqa izoh]

⏰ JOYLASH VAQTI:
[Eng yaxshi vaqt va sababi]

📝 QISQA POST MATNI NAMUNASI:
[Tayyor post matni]`;

  try {
    const result = await askAI(systemPrompt, userPrompt);
    await deleteMessage(chatId, loading.message_id);
    await bot.sendMessage(
      chatId,
      `💡 *Bugungi tavsiyalar (${nisha} | ${platform})*\n\n${result}`,
      { parse_mode: "Markdown", ...MAIN_MENU }
    );
  } catch (error) {
    await deleteMessage(chatId, loading.message_id);
    await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
  }
}

// ─── Step Machine ──────────────────────────────────────────────────────────────
async function handleStep(chatId, text, state, msg) {
  const { feature, step } = state;

  // ══════════════════════════════════════════════
  // 🚀 KONTENT YARATISH (mavjud)
  // ══════════════════════════════════════════════
  if (feature === "content") {
    if (step === "nisha") {
      setState(chatId, { feature: "content", step: "platform", nisha: text });
      saveUser(msg, { nisha: text });
      await bot.sendMessage(
        chatId,
        `✅ Nisha: *${text}*\n\n2️⃣ Platformani tanlang:`,
        { parse_mode: "Markdown", ...PLATFORM_KEYBOARD }
      );
      return;
    }

    if (step === "platform") {
      const platformMap = {
        "📸 Instagram": "Instagram",
        "🎵 TikTok": "TikTok",
        "✈️ Telegram": "Telegram",
        "▶️ YouTube": "YouTube",
      };
      const platform = platformMap[text] || text;
      const { nisha } = state;
      saveUser(msg, { platform });
      trackRequest(chatId, "kontent_yaratish");

      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz professional SMM mutaxassisi va kontent menejerisiz. 
Har doim o'zbek tilida javob bering. Kontent professional, jalb qiluvchi va samarali bo'lsin.`;

      const userPrompt = `Quyidagi biznes uchun ${platform} platformasiga post tayyorla:

Biznes/Nisha: ${nisha}
Platforma: ${platform}

Quyidagi formatda ber:

📝 POST MATNI:
[Asosiy post matni - 150-200 so'z]

✍️ CAPTION:
[Qisqa va e'tiborni tortadigan sarlavha]

📣 CTA (Harakatga chaqiruv):
[Aniq va kuchli harakatga chaqiruv]

#️⃣ HASHTAGLAR:
[15-20 ta tegishli hashtag]

💡 MASLAHAT:
[Bu kontent uchun 1-2 ta muhim maslahat]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `🚀 Sizning kontentingiz tayyor!\n\n${result}`, {
          ...MAIN_MENU,
        });
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // 🎬 REEL / VIDEO (mavjud)
  // ══════════════════════════════════════════════
  if (feature === "reel") {
    if (step === "nisha") {
      setState(chatId, { feature: "reel", step: "platform", nisha: text });
      saveUser(msg, { nisha: text });
      await bot.sendMessage(
        chatId,
        `✅ Nisha: *${text}*\n\n2️⃣ Platformani tanlang:`,
        { parse_mode: "Markdown", ...PLATFORM_KEYBOARD }
      );
      return;
    }

    if (step === "platform") {
      const platformMap = {
        "📸 Instagram": "Instagram Reels",
        "🎵 TikTok": "TikTok",
        "✈️ Telegram": "Telegram Video",
        "▶️ YouTube": "YouTube Shorts",
      };
      const platform = platformMap[text] || text;
      const { nisha } = state;
      saveUser(msg, { platform });
      trackRequest(chatId, "reel_video");

      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz professional video rejissyor va SMM mutaxassisisiz.
O'zbek tilida professional video ssenarilari yozing. Kreativ, qiziqarli va viral bo'ladigan kontent yarating.`;

      const userPrompt = `Quyidagi nisha uchun ${platform} da viral bo'ladigan reel/video ssenariy yoz:

Nisha: ${nisha}
Platforma: ${platform}

Quyidagi formatda ber:

🎣 HOOK (Dastlabki 3 soniya):
[Tomoshabinni darhol ushlab qoladigan ochilish]

🎬 REEL SSENARIY:
[Kadr-kadr batafsil ssenariy]

📽️ KADRLAR KETMA-KETLIGI:
Kadr 1: [tavsif + davomiyligi]
Kadr 2: [tavsif + davomiyligi]
Kadr 3: [tavsif + davomiyligi]
Kadr 4: [tavsif + davomiyligi]
Kadr 5: [tavsif + davomiyligi]
[va hokazo...]

📣 CTA:
[Kuchli harakatga chaqiruv]

✍️ CAPTION:
[Post uchun caption va hashtaglar]

🎵 MUSIQA TAVSIYASI:
[Mos musiqa uslubi yoki trend audio]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `🎬 Sizning Reel ssenariyingiz tayyor!\n\n${result}`, {
          ...MAIN_MENU,
        });
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // 📅 KONTENT KALENDAR (mavjud)
  // ══════════════════════════════════════════════
  if (feature === "calendar") {
    if (step === "nisha") {
      setState(chatId, { feature: "calendar", step: "duration", nisha: text });
      saveUser(msg, { nisha: text });
      await bot.sendMessage(
        chatId,
        `✅ Nisha: *${text}*\n\n2️⃣ Kontent reja davomiyligini tanlang:`,
        { parse_mode: "Markdown", ...DURATION_KEYBOARD }
      );
      return;
    }

    if (step === "duration") {
      const durationMap = { "📆 7 kun": 7, "📅 30 kun": 30 };
      const days = durationMap[text] || 7;
      const { nisha } = state;
      trackRequest(chatId, "kontent_kalendar");

      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz tajribali SMM menejer va kontent strategisiz.
O'zbek tilida professional kontent rejalari tuzing. Har bir kun uchun aniq va amaliy kontent tavsiyalari bering.`;

      const userPrompt = `Quyidagi nisha uchun ${days} kunlik kontent kalendar tuz:

Nisha: ${nisha}
Davomiylik: ${days} kun

${days === 7
  ? `Har bir kun uchun quyidagilarni ber:
📅 KUN X - [Sana yoki kun nomi]
📌 Kontent turi: [Post/Reel/Story/Carousel]
💡 Mavzu: [Aniq mavzu]
📝 Qisqa tavsif: [Nima haqida bo'lishi]
⏰ Eng yaxshi vaqt: [E'lon vaqti]
#️⃣ Asosiy hashtaglar: [3-5 ta]`
  : `30 kunni 4 haftaga bo'lib ber:

🗓️ HAFTA 1 - [Umumiy tema]
Kunlar ro'yxati va qisqa tavsiflar

🗓️ HAFTA 2 - [Umumiy tema]
Kunlar ro'yxati va qisqa tavsiflar

🗓️ HAFTA 3 - [Umumiy tema]
Kunlar ro'yxati va qisqa tavsiflar

🗓️ HAFTA 4 - [Umumiy tema]
Kunlar ro'yxati va qisqa tavsiflar

Har hafta oxirida: Hafta xulosasi va natijani o'lchash ko'rsatkichlari`}

💡 UMUMIY MASLAHATLAR:
[3-5 ta muhim maslahat]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(
          chatId,
          `📅 ${days} kunlik kontent kalendaringiz tayyor!\n\n${result}`,
          { ...MAIN_MENU }
        );
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // 🔥 VIRAL G'OYALAR (mavjud)
  // ══════════════════════════════════════════════
  if (feature === "viral") {
    if (step === "nisha") {
      const nisha = text;
      saveUser(msg, { nisha });
      trackRequest(chatId, "viral_goyalar");
      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz viral kontent mutaxassisi va ijodiy strategisiz.
O'zbek tilida original, kreativ va viral bo'lish potensialiga ega g'oyalar yarating.`;

      const userPrompt = `Quyidagi nisha uchun viral kontent g'oyalari ber:

Nisha: ${nisha}

🎬 20 TA REEL G'OYASI:
(Har bir g'oya uchun: sarlavha + qisqa tavsif + nima uchun viral bo'ladi)

1. [G'oya sarlavhasi]
   📝 [Qisqa tavsif]
   🔥 [Viral sababi]

2. [G'oya sarlavhasi]
   📝 [Qisqa tavsif]
   🔥 [Viral sababi]

[3-20 gacha davom etsin]

---

📝 20 TA POST G'OYASI:
(Har bir g'oya uchun: sarlavha + qisqa tavsif + kontent formati)

1. [G'oya sarlavhasi]
   📝 [Qisqa tavsif]
   📌 [Format]

2. [G'oya sarlavhasi]
   📝 [Qisqa tavsif]
   📌 [Format]

[3-20 gacha davom etsin]

💡 TOP 3 ENG KUCHLI G'OYA:
[Birinchi amalga oshirish kerak bo'lgan 3 ta g'oya]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(
          chatId,
          `🔥 40 ta viral g'oya tayyor!\n\n${result}`,
          { ...MAIN_MENU }
        );
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // 📈 SMM AUDIT (mavjud)
  // ══════════════════════════════════════════════
  if (feature === "audit") {
    if (step === "biznes") {
      setState(chatId, { feature: "audit", step: "platform", biznes: text });
      await bot.sendMessage(
        chatId,
        `✅ Biznes: *${text}*\n\n2️⃣ Qaysi platformada auditni o'tkazaylik?`,
        { parse_mode: "Markdown", ...PLATFORM_KEYBOARD }
      );
      return;
    }

    if (step === "platform") {
      const platformMap = {
        "📸 Instagram": "Instagram",
        "🎵 TikTok": "TikTok",
        "✈️ Telegram": "Telegram",
        "▶️ YouTube": "YouTube",
      };
      const platform = platformMap[text] || text;
      setState(chatId, { ...state, step: "muammo", platform });
      await bot.sendMessage(
        chatId,
        `✅ Platforma: *${platform}*\n\n3️⃣ Asosiy muammo yoki maqsadingizni yozing.\n\n*Misol:* Obunachi kam o'smoqda, Engagement past, Sotuvlar yo'q...`,
        { parse_mode: "Markdown", reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
      );
      return;
    }

    if (step === "muammo") {
      const { biznes, platform } = state;
      const muammo = text;
      trackRequest(chatId, "smm_audit");

      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz 10 yillik tajribaga ega professional SMM auditor va raqamli marketing mutaxassisisiz.
O'zbek tilida chuqur tahlil va amaliy tavsiyalar bering.`;

      const userPrompt = `Quyidagi biznes uchun ${platform} da SMM audit o'tkaz:

Biznes turi: ${biznes}
Platforma: ${platform}
Asosiy muammo: ${muammo}

Quyidagi formatda to'liq audit hisoboti ber:

📊 UMUMIY HOLAT TAHLILI:
[Biznes va platforma haqida umumiy mulohaza]

✅ KUCHLI TOMONLAR:
1. [Kuchli tomon] - [Izoh]
2. [Kuchli tomon] - [Izoh]
3. [Kuchli tomon] - [Izoh]
4. [Kuchli tomon] - [Izoh]
5. [Kuchli tomon] - [Izoh]

❌ ZAIF TOMONLAR:
1. [Zaif tomon] - [Nima uchun muammo]
2. [Zaif tomon] - [Nima uchun muammo]
3. [Zaif tomon] - [Nima uchun muammo]
4. [Zaif tomon] - [Nima uchun muammo]
5. [Zaif tomon] - [Nima uchun muammo]

🎯 ASOSIY MUAMMO TAHLILI:
[${muammo} muammosi bo'yicha chuqur tahlil]

💡 TAVSIYALAR (Ustuvorlik bo'yicha):
🔴 DARHOL (1-7 kun):
1. [Tavsiya] - [Qanday amalga oshirish]
2. [Tavsiya] - [Qanday amalga oshirish]

🟡 QISQA MUDDATLI (1 oy):
1. [Tavsiya] - [Qanday amalga oshirish]
2. [Tavsiya] - [Qanday amalga oshirish]

🟢 UZOQ MUDDATLI (3 oy):
1. [Tavsiya] - [Qanday amalga oshirish]
2. [Tavsiya] - [Qanday amalga oshirish]

📈 KPI VA MAQSADLAR:
[O'lchash mumkin bo'lgan maqsadlar va ko'rsatkichlar]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(
          chatId,
          `📈 SMM Audit hisoboti tayyor!\n\n${result}`,
          { ...MAIN_MENU }
        );
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // 🎯 MARKETING STRATEGIYA (mavjud)
  // ══════════════════════════════════════════════
  if (feature === "marketing") {
    if (step === "biznes") {
      setState(chatId, { feature: "marketing", step: "shahar", biznes: text });
      await bot.sendMessage(
        chatId,
        `✅ Biznes: *${text}*\n\n2️⃣ Shahringizni yozing.\n\n*Misol:* Toshkent, Samarqand, Namangan...`,
        { parse_mode: "Markdown", reply_markup: { keyboard: [["🔙 Orqaga"]], resize_keyboard: true } }
      );
      return;
    }

    if (step === "shahar") {
      setState(chatId, { ...state, step: "budjet", shahar: text });
      await bot.sendMessage(
        chatId,
        `✅ Shahar: *${text}*\n\n3️⃣ Oylik reklama budjeti (so'm yoki dollar):`,
        {
          parse_mode: "Markdown",
          reply_markup: {
            keyboard: [
              ["💵 $50-100", "💵 $100-300"],
              ["💵 $300-500", "💵 $500+"],
              ["🔙 Orqaga"],
            ],
            resize_keyboard: true,
          },
        }
      );
      return;
    }

    if (step === "budjet") {
      const budjetMap = {
        "💵 $50-100": "$50-100",
        "💵 $100-300": "$100-300",
        "💵 $300-500": "$300-500",
        "💵 $500+": "$500+",
      };
      const budjet = budjetMap[text] || text;
      const { biznes, shahar } = state;
      trackRequest(chatId, "marketing_strategiya");

      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz Markaziy Osiyo bozorini, ayniqsa O'zbekiston bozorini yaxshi biladigan raqamli marketing strategisiz.
O'zbek tilidagi bozor xususiyatlarini hisobga olgan holda amaliy strategiyalar bering.`;

      const userPrompt = `Quyidagi biznes uchun to'liq marketing strategiya ishlab chiq:

Biznes turi: ${biznes}
Shahar: ${shahar}
Oylik reklama budjeti: ${budjet}

Quyidagi formatda to'liq strategiya ber:

👥 MAQSADLI AUDITORIYA:
Demografiya:
- Yosh: [yosh oralig'i]
- Jinsi: [nisbati]
- Daromad: [daraja]
- Qiziqishlar: [ro'yxat]

Psixografiya:
- [Auditoriya xarakteri va xulq-atvori]

📍 GEO TARGETING:
- Asosiy hududlar: [${shahar} da aniq joylar]
- Radius: [km]

🎯 TARGET SOZLAMALARI:
Facebook/Instagram Ads:
- Interest targeting: [aniq qiziqishlar]
- Behavior targeting: [xulq-atvor]
- Lookalike audience: [tavsiya]

💰 BUDJET TAQSIMOTI (${budjet}/oy):
- Instagram/Facebook: [%] = [$]
- TikTok Ads: [%] = [$]
- Telegram Ads: [%] = [$]
- Zaxira: [%] = [$]

🎨 KREATIV G'OYALAR:
1. [Kreativ konsepsiya] - [Tavsif]
2. [Kreativ konsepsiya] - [Tavsif]
3. [Kreativ konsepsiya] - [Tavsif]
4. [Kreativ konsepsiya] - [Tavsif]
5. [Kreativ konsepsiya] - [Tavsif]

✍️ REKLAMA MATNI NAMUNALARI:
📌 Qisqa variant (Instagram/TikTok):
[Reklama matni]

📌 Batafsil variant (Facebook):
[Reklama matni]

📈 KUTILAYOTGAN NATIJALAR (1 oyda):
- Reach: [taxminiy]
- Click: [taxminiy]
- Lead: [taxminiy]
- Konversiya: [taxminiy %]

⚠️ MUHIM ESLATMALAR:
[${shahar} bozori uchun maxsus tavsiyalar]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(
          chatId,
          `🎯 Marketing strategiyangiz tayyor!\n\n${result}`,
          { ...MAIN_MENU }
        );
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // 💡 BUGUN NIMA JOYLASAM? - profile to'ldirish
  // ══════════════════════════════════════════════
  if (feature === "todayidea") {
    if (step === "nisha") {
      setState(chatId, { feature: "todayidea", step: "platform", nisha: text });
      saveUser(msg, { nisha: text });
      await bot.sendMessage(
        chatId,
        `✅ Nisha: *${text}*\n\n2️⃣ Asosiy platformangizni tanlang:`,
        { parse_mode: "Markdown", ...PLATFORM_KEYBOARD }
      );
      return;
    }

    if (step === "platform") {
      const platformMap = {
        "📸 Instagram": "Instagram",
        "🎵 TikTok": "TikTok",
        "✈️ Telegram": "Telegram",
        "▶️ YouTube": "YouTube",
      };
      const platform = platformMap[text] || text;
      const { nisha } = state;
      saveUser(msg, { platform });
      trackRequest(chatId, "bugun_nima_joylasam");

      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz professional SMM mutaxassisisiz. O'zbek tilida qisqa, aniq va amaliy tavsiyalar bering.`;
      const userPrompt = `Bugun ${platform} da nima joylash kerakligi haqida tavsiya ber:

Yo'nalish/Nisha: ${nisha}
Platforma: ${platform}
Bugungi kun: ${new Date().toLocaleDateString("uz-UZ", { weekday: "long", day: "numeric", month: "long" })}

Quyidagi formatda ber:

📅 BUGUNGI TAVSIYA:
[Bugun nima joylash kerakligi va sababi]

💡 3 TA G'OYA:
1. [G'oya va qisqa izoh]
2. [G'oya va qisqa izoh]
3. [G'oya va qisqa izoh]

⏰ JOYLASH VAQTI:
[Eng yaxshi vaqt va sababi]

📝 QISQA POST MATNI NAMUNASI:
[Tayyor post matni]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(
          chatId,
          `💡 *Bugungi tavsiyalar (${nisha} | ${platform})*\n\n${result}`,
          { parse_mode: "Markdown", ...MAIN_MENU }
        );
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `💡 Bugungi tavsiyalar (${nisha} | ${platform})\n\n${result}`, { ...MAIN_MENU });
      }
    }
    if (step === "platform") {
      const platformMap = {
        "📸 Instagram": "Instagram",
        "🎵 TikTok": "TikTok",
        "✈️ Telegram": "Telegram",
        "▶️ YouTube": "YouTube",
      };
      const platform = platformMap[text] || text;
      const { yonalish } = state;
      saveUser(msg, { platform });
      trackRequest(chatId, "bugun_nima_joylasam");

      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz professional SMM mutaxassisisiz. O'zbek tilida qisqa, aniq va amaliy tavsiyalar bering.`;
      const userPrompt = `Bugun ${platform} da nima joylash kerakligi haqida tavsiya ber:

Yo'nalish/Nisha: ${yonalish}
Platforma: ${platform}
Bugungi kun: ${new Date().toLocaleDateString("uz-UZ", { weekday: "long", day: "numeric", month: "long" })}

Quyidagi formatda ber:

📅 BUGUNGI TAVSIYA:
[Bugun nima joylash kerakligi va sababi]

💡 3 TA G'OYA:
1. [G'oya va qisqa izoh]
2. [G'oya va qisqa izoh]
3. [G'oya va qisqa izoh]

⏰ JOYLASH VAQTI:
[Eng yaxshi vaqt va sababi]

📝 QISQA POST MATNI NAMUNASI:
[Tayyor post matni]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `💡 Bugungi tavsiyalar (${yonalish} | ${platform})\n\n${result}`, { ...MAIN_MENU });
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // 📖 STORY G'OYALARI (yangi)
  // ══════════════════════════════════════════════
  if (feature === "story") {
    if (step === "nisha") {
      const nisha = text;
      saveUser(msg, { nisha });
      trackRequest(chatId, "story_goyalari");
      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz Instagram va Telegram story mutaxassisisiz.
O'zbek tilida kreativ, qiziqarli va o'quvchini jalb qiluvchi story g'oyalari yarating.`;

      const userPrompt = `Quyidagi nisha uchun story g'oyalari ber:

Nisha: ${nisha}

📖 20 TA STORY G'OYASI:
(Har bir g'oya uchun: mavzu + nima ko'rsatish + maqsad)

1. 📌 Mavzu: [mavzu]
   🎬 Kontent: [nima ko'rsatish]
   🎯 Maqsad: [nima uchun]

2. 📌 Mavzu: [mavzu]
   🎬 Kontent: [nima ko'rsatish]
   🎯 Maqsad: [nima uchun]

[3-20 gacha davom etsin]

---

📊 5 TA SO'ROVNOMA G'OYASI:
1. [So'rovnoma savoli] — [Javob variantlari]
2. [So'rovnoma savoli] — [Javob variantlari]
3. [So'rovnoma savoli] — [Javob variantlari]
4. [So'rovnoma savoli] — [Javob variantlari]
5. [So'rovnoma savoli] — [Javob variantlari]

---

❓ 5 TA SAVOL-JAVOB G'OYASI:
(Auditoriya bilan interaktiv muloqot uchun)
1. [Savol]
2. [Savol]
3. [Savol]
4. [Savol]
5. [Savol]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(
          chatId,
          `📖 Story g'oyalari tayyor!\n\n${result}`,
          { ...MAIN_MENU }
        );
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // ✍️ POST MATNI YOZISH (yangi)
  // ══════════════════════════════════════════════
  if (feature === "postwrite") {
    if (step === "nisha") {
      setState(chatId, { feature: "postwrite", step: "style", nisha: text });
      saveUser(msg, { nisha: text });
      await bot.sendMessage(
        chatId,
        `✅ Mavzu: *${text}*\n\n2️⃣ Post uslubini tanlang:`,
        { parse_mode: "Markdown", ...POST_STYLE_KEYBOARD }
      );
      return;
    }

    if (step === "style") {
      const styleMap = {
        "💸 Sotuv uslubi": "sotuv",
        "🤝 Ishonch uslubi": "ishonch",
        "🎯 Qiziqtirish uslubi": "qiziqtirish",
        "⚡ Qisqa uslub": "qisqa",
        "📜 Uzun uslub": "uzun",
      };
      const style = styleMap[text] || "sotuv";
      const { nisha } = state;
      trackRequest(chatId, "post_matni_yozish");

      const loading = await sendLoading(chatId);

      const styleDesc = {
        sotuv: "Sotuvga yo'naltirilgan, CTA kuchli, urgency yaratuvchi",
        ishonch: "Ishonch va ekspertlik ko'rsatuvchi, mijoz fikrlari, faktlar",
        qiziqtirish: "Qiziquvchanlikni uyg'otuvchi, savol bilan boshlangan, suspense",
        qisqa: "50-80 so'z, lo'nda, punch-line bilan tugaydigan",
        uzun: "250-350 so'z, hikoya formatida, emotsional, chuqur",
      };

      const systemPrompt = `Siz professional kontent yozuvchi va copywritersiz.
O'zbek tilida samarali, e'tiborni tortuvchi va natijaviy post matnlari yozing.`;

      const userPrompt = `Quyidagi mavzu uchun post matni yoz:

Mavzu/Biznes: ${nisha}
Uslub: ${style} (${styleDesc[style]})

Quyidagi formatda ber:

✍️ POST MATNI:
[Asosiy matn — tanlangan uslubda]

📣 CTA:
[Kuchli harakatga chaqiruv]

💡 NIMA UCHUN ISHLAYDI:
[Bu matn nima uchun samarali ekanligi — 1-2 jumla]

🔄 ALTERNATIV VARIANT:
[Xuddi shu mavzuda biroz boshqacha uslubda qisqa variant]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(
          chatId,
          `✍️ Post matni tayyor! (${Object.keys(styleMap).find(k => styleMap[k] === style) || text})\n\n${result}`,
          { ...MAIN_MENU }
        );
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // #️⃣ HASHTAG TANLASH (yangi)
  // ══════════════════════════════════════════════
  if (feature === "hashtag") {
    if (step === "nisha") {
      const nisha = text;
      saveUser(msg, { nisha });
      trackRequest(chatId, "hashtag_tanlash");
      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz Instagram va TikTok hashtag mutaxassisisiz.
O'zbek va xalqaro bozor uchun samarali hashtaglar tanlang.`;

      const userPrompt = `Quyidagi yo'nalish uchun 30 ta eng samarali hashtag tanlang:

Yo'nalish/Nisha: ${nisha}

Quyidagi formatda ber:

🔥 10 TA KATTA HASHTAG (1M+ post):
[Hashtaglar]

📊 10 TA O'RTA HASHTAG (100K-1M post):
[Hashtaglar]

🎯 10 TA NICHE HASHTAG (10K-100K post, eng samarali):
[Hashtaglar]

💡 FOYDALANISH STRATEGIYASI:
[Qaysi hashtaglarni qachon va qanday ishlatish kerak — qisqa maslahat]

🇺🇿 O'ZBEK BOZORI UCHUN:
[O'zbek tilidagi yoki mahalliy 5-7 ta hashtag]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(
          chatId,
          `#️⃣ 30 ta hashtag tayyor!\n\n${result}`,
          { ...MAIN_MENU }
        );
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // 💰 SAVDONI OSHIRISH (yangi)
  // ══════════════════════════════════════════════
  if (feature === "sales") {
    if (step === "product") {
      const product = text;
      trackRequest(chatId, "savdoni_oshirish");
      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz O'zbekiston bozorini yaxshi biladigan savdo strategisti va copywritersiz.
O'zbek tilida real, amaliy va natija beruvchi savdo strategiyalari taklif qiling.`;

      const userPrompt = `Quyidagi mahsulot/xizmat uchun savdoni oshirish strategiyasi ber:

Mahsulot/Xizmat: ${product}

Quyidagi formatda to'liq strategiya ber:

📊 SAVDO TAHLILI:
[Ushbu mahsulot/xizmatni sotishda asosiy muammolar va imkoniyatlar]

🎯 SAVDO STRATEGIYASI:
1. [Strategiya] — [Qanday ishlaydi]
2. [Strategiya] — [Qanday ishlaydi]
3. [Strategiya] — [Qanday ishlaydi]
4. [Strategiya] — [Qanday ishlaydi]
5. [Strategiya] — [Qanday ishlaydi]

🎁 AKSIYA G'OYALARI (5 ta):
1. [Aksiya nomi] — [Tavsif va davomiyligi]
2. [Aksiya nomi] — [Tavsif va davomiyligi]
3. [Aksiya nomi] — [Tavsif va davomiyligi]
4. [Aksiya nomi] — [Tavsif va davomiyligi]
5. [Aksiya nomi] — [Tavsif va davomiyligi]

📣 CTA VARIANTLARI (5 ta):
1. [Kuchli CTA]
2. [Kuchli CTA]
3. [Kuchli CTA]
4. [Kuchli CTA]
5. [Kuchli CTA]

✍️ REKLAMA MATNLARI:
📌 Instagram/TikTok uchun (qisqa):
[Tayyor matn]

📌 Telegram uchun (batafsil):
[Tayyor matn]

📌 Story uchun (juda qisqa):
[Tayyor matn]

💡 MUHIM MASLAHAT:
[Bu mahsulot/xizmatni sotishda eng muhim 2-3 ta jihat]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(
          chatId,
          `💰 Savdo strategiyangiz tayyor!\n\n${result}`,
          { ...MAIN_MENU }
        );
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ══════════════════════════════════════════════
  // 🔍 RAQIBLARNI TAHLIL (yangi)
  // ══════════════════════════════════════════════
  if (feature === "competitor") {
    if (step === "info") {
      const competitor = text;
      trackRequest(chatId, "raqib_tahlil");
      const loading = await sendLoading(chatId);

      const systemPrompt = `Siz raqobat tahlili mutaxassisi va SMM strategisiz.
O'zbek tilida chuqur, ob'ektiv va amaliy raqib tahlili qiling.`;

      const userPrompt = `Quyidagi raqib haqida tahlil ber:

Raqib ma'lumoti: ${competitor}

Quyidagi formatda to'liq tahlil ber:

🔍 RAQIB PROFILI:
[Raqib haqida umumiy ma'lumot va tahmin]

✅ KUCHLI TOMONLARI:
1. [Kuchli tomon] — [Nima uchun samarali]
2. [Kuchli tomon] — [Nima uchun samarali]
3. [Kuchli tomon] — [Nima uchun samarali]
4. [Kuchli tomon] — [Nima uchun samarali]
5. [Kuchli tomon] — [Nima uchun samarali]

❌ ZAIF TOMONLARI:
1. [Zaif tomon] — [Qanday foydalanish mumkin]
2. [Zaif tomon] — [Qanday foydalanish mumkin]
3. [Zaif tomon] — [Qanday foydalanish mumkin]
4. [Zaif tomon] — [Qanday foydalanish mumkin]
5. [Zaif tomon] — [Qanday foydalanish mumkin]

🚀 RAQIBDAN USTUN CHIQISH YO'LLARI:
1. [Strategiya] — [Qanday amalga oshirish]
2. [Strategiya] — [Qanday amalga oshirish]
3. [Strategiya] — [Qanday amalga oshirish]
4. [Strategiya] — [Qanday amalga oshirish]
5. [Strategiya] — [Qanday amalga oshirish]

💡 FARQLANISH STRATEGIYASI:
[Raqibdan qanday farqlanish va o'z pozitsiyangizni yaratish — amaliy tavsiya]

⚡ DARHOL AMALGA OSHIRISH MUMKIN BO'LGAN 3 QADAM:
1. [Qadam]
2. [Qadam]
3. [Qadam]`;

      try {
        const result = await askAI(systemPrompt, userPrompt);
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(
          chatId,
          `🔍 Raqib tahlili tayyor!\n\n${result}`,
          { ...MAIN_MENU }
        );
      } catch (error) {
        await deleteMessage(chatId, loading.message_id);
        await bot.sendMessage(chatId, `❌ Xatolik yuz berdi: ${error.message}`, MAIN_MENU);
      }

      clearState(chatId);
      return;
    }
  }

  // ── Fallback ──
  await bot.sendMessage(chatId, "Iltimos, menyudan birini tanlang 👇", MAIN_MENU);
  clearState(chatId);
}

// ─── Polling errors ───────────────────────────────────────────────────────────
bot.on("polling_error", (error) => {
  console.error("Polling xatolik:", error.message);
});

bot.on("error", (error) => {
  console.error("Bot xatolik:", error.message);
});

console.log("🤖 Postifly AI SMM Bot ishga tushdi...");

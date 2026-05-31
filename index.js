// ============================================================
//  🤖 POSTIFLY AI — Telegram Bot (OpenRouter AI versiyasi)
//  Real AI yordamida Uzbek kontent yaratuvchi bot
//  Texnologiyalar: Node.js + node-telegram-bot-api + axios
// ============================================================

// --- Kerakli kutubxonalar ---
const TelegramBot = require("node-telegram-bot-api");
const axios = require("axios");

// ============================================================
//  🔑 SOZLAMALAR — Bu yerga o'z kalitlaringizni qo'ying
// ============================================================

// 1. Telegram bot tokeningiz (BotFather dan olinadi)
//    Qanday olish: https://t.me/BotFather → /newbot
const TELEGRAM_TOKEN =  process.env.TELEGRAM_TOKEN;

// 2. OpenRouter API kalitingiz (bepul model ishlaydi)
//    Qanday olish: https://openrouter.ai → Sign up → API Keys
const OPENROUTER_API_KEY =process.env.OPENROUTER_API_KEY;

// 3. OpenRouter da ishlatiladigan bepul AI model
//    Bu model bepul va tez ishlaydi
const AI_MODEL = "openai/gpt-3.5-turbo";

// ============================================================
//  🚀 BOTNI ISHGA TUSHIRISH
// ============================================================
const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });

// ============================================================
//  📋 MENYU TUGMALARI (o'zgarishsiz qoldi)
// ============================================================
const mainMenu = {
  reply_markup: {
    keyboard: [
      ["🍔 Burger post", "☕ Coffee post"],
      ["💪 Fitness post", "📚 Ingliz tili"],
      ["🚗 Avto kontent", "🛍 Do'kon posti"],
      ["💡 Kontent idea"],
    ],
    resize_keyboard: true,
    persistent: true,
  },
};

// ============================================================
//  🧠 AI PROMPT SHABLONLARI
//  Har bir kategoriya uchun AI ga beriladigan vazifa
// ============================================================
const prompts = {
  "🍔 Burger post":
    "Siz professional SMM mutaxassisisiz. Burger restoran uchun Uzbek tilida quyidagilarni yozing:\n1. 5 ta ijodiy post g'oyasi (har biri 1-2 jumladan iborat)\n2. 1 ta jalb qiluvchi caption (2-3 jumla)\n3. 10 ta tegishli hashtag\nFaqat Uzbek tilida yozing. Zamonaviy emoji ishlating.",

  "☕ Coffee post":
    "Siz professional SMM mutaxassisisiz. Qahvaxona yoki kafe uchun Uzbek tilida quyidagilarni yozing:\n1. 5 ta ijodiy post g'oyasi (har biri 1-2 jumladan iborat)\n2. 1 ta jalb qiluvchi caption (2-3 jumla)\n3. 10 ta tegishli hashtag\nFaqat Uzbek tilida yozing. Zamonaviy emoji ishlating.",

  "💪 Fitness post":
    "Siz professional SMM mutaxassisisiz. Fitness markazi yoki sport zali uchun Uzbek tilida quyidagilarni yozing:\n1. 5 ta ijodiy post g'oyasi (har biri 1-2 jumladan iborat)\n2. 1 ta jalb qiluvchi caption (2-3 jumla)\n3. 10 ta tegishli hashtag\nFaqat Uzbek tilida yozing. Zamonaviy emoji ishlating.",

  "📚 Ingliz tili":
    "Siz professional SMM mutaxassisisiz. Ingliz tili o'rgatuvchi kurs yoki blog uchun Uzbek tilida quyidagilarni yozing:\n1. 5 ta ijodiy post g'oyasi (har biri 1-2 jumladan iborat)\n2. 1 ta jalb qiluvchi caption (2-3 jumla)\n3. 10 ta tegishli hashtag\nFaqat Uzbek tilida yozing. Zamonaviy emoji ishlating.",

  "🚗 Avto kontent":
    "Siz professional SMM mutaxassisisiz. Avtomobil sotuvi yoki avto servis uchun Uzbek tilida quyidagilarni yozing:\n1. 5 ta ijodiy post g'oyasi (har biri 1-2 jumladan iborat)\n2. 1 ta jalb qiluvchi caption (2-3 jumla)\n3. 10 ta tegishli hashtag\nFaqat Uzbek tilida yozing. Zamonaviy emoji ishlating.",

  "🛍 Do'kon posti":
    "Siz professional SMM mutaxassisisiz. Online yoki offline do'kon uchun Uzbek tilida quyidagilarni yozing:\n1. 5 ta ijodiy post g'oyasi (har biri 1-2 jumladan iborat)\n2. 1 ta jalb qiluvchi caption (2-3 jumla)\n3. 10 ta tegishli hashtag\nFaqat Uzbek tilida yozing. Zamonaviy emoji ishlating.",

  "💡 Kontent idea":
    "Siz professional SMM mutaxassisisiz. Har qanday Uzbek biznes uchun universal kontent g'oyalari Uzbek tilida quyidagilarni yozing:\n1. 7 ta ijodiy va universal post g'oyasi (har biri 1-2 jumladan iborat)\n2. 1 ta jalb qiluvchi caption (2-3 jumla)\n3. 10 ta universal hashtag\nFaqat Uzbek tilida yozing. Zamonaviy emoji ishlating.",
};

// ============================================================
//  🤖 AI DAN KONTENT OLISH FUNKSIYASI
//  OpenRouter API ga so'rov yuboradi va javob qaytaradi
// ============================================================
async function generateAIContent(category) {
  // Kategoriya uchun prompt mavjudligini tekshirish
  const prompt = prompts[category];
  if (!prompt) return null;

  try {
    // OpenRouter API ga POST so'rov yuborish
    const response = await axios.post(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        model: AI_MODEL,
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
        max_tokens: 800,        // Javob uzunligi chegarasi
        temperature: 0.8,       // Ijodkorlik darajasi (0=aniq, 1=ijodiy)
      },
      {
        headers: {
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          // OpenRouter talab qiladigan qo'shimcha headerlar
          "HTTP-Referer": "https://postifly.ai",
          "X-Title": "Postifly AI Bot",
        },
      }
    );

    // AI javobini ajratib olish
    const aiText = response.data.choices[0].message.content;
    return aiText;

  } catch (error) {
    // Xato turiga qarab maxsus xabar qaytarish
    if (error.response?.status === 401) {
      return "❌ API kalit noto'g'ri. Iltimos, OPENROUTER_API_KEY ni tekshiring.";
    }
    if (error.response?.status === 429) {
      return "⏳ So'rovlar chegarasiga yetildi. Biroz kuting va qayta urinib ko'ring.";
    }
    // Boshqa xatolar uchun umumiy xabar
    console.error("OpenRouter API xatosi:", error.message);
    return "⚠️ AI javob bera olmadi. Internet aloqasini yoki API kalitni tekshiring.";
  }
}

// ============================================================
//  🎨 XABARNI CHIROYLI FORMATLASH
//  AI javobini Telegram uchun bezatish
// ============================================================
function formatMessage(category, aiContent) {
  const divider = "─".repeat(28);

  return (
    `✨ *${category.toUpperCase()} — AI KONTENT*\n` +
    `${divider}\n\n` +
    `${aiContent}\n\n` +
    `${divider}\n` +
    `_🤖 Postifly AI tomonidan yaratildi_`
  );
}

// ============================================================
//  👋 /START KOMANDASI
// ============================================================
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  const firstName = msg.from.first_name || "Do'stim";

  const welcomeMessage =
    `🌟 *Xush kelibsiz, ${firstName}!*\n\n` +
    `Men — *Postifly AI*, real sun'iy intellekt bilan ishlaydigan kontent yordamchingiz! 🤖✨\n\n` +
    `📲 *Men nima qila olaman?*\n` +
    `• AI yordamida post g'oyalari yarataman\n` +
    `• Tayyor caption va hashtag-lar beraman\n` +
    `• Har safar yangi va noyob kontent\n\n` +
    `${" ─".repeat(14)}\n` +
    `👇 *Quyidagi menyudan kategoriyani tanlang:*`;

  bot.sendMessage(chatId, welcomeMessage, {
    parse_mode: "Markdown",
    ...mainMenu,
  });
});

// ============================================================
//  📩 XABARLARNI QAYTA ISHLASH
//  Foydalanuvchi menyu tugmasini bosganida ishlaydi
// ============================================================
bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;

  // /start va boshqa komandalarga aralashmaslik
  if (!text || text.startsWith("/")) return;

  // Tanlangan kategoriya bizda bormi?
  if (prompts[text]) {

    // Foydalanuvchiga "yuklanmoqda" xabari yuborish
    const loadingMsg = await bot.sendMessage(
      chatId,
      "⏳ *AI kontent tayyorlanmoqda...*\n_Biroz kuting, bu 5-10 soniya olishi mumkin._",
      { parse_mode: "Markdown" }
    );

    // Typing animatsiyasini ko'rsatish
    bot.sendChatAction(chatId, "typing");

    // 🤖 AI dan kontent so'rash (async/await bilan)
    const aiContent = await generateAIContent(text);

    // "Yuklanmoqda" xabarini o'chirish
    bot.deleteMessage(chatId, loadingMsg.message_id).catch(() => {});

    // AI javobini formatlash va yuborish
    const formattedMessage = formatMessage(text, aiContent);

    bot.sendMessage(chatId, formattedMessage, {
      parse_mode: "Markdown",
      ...mainMenu,
    });

  } else {
    // Noma'lum xabar — foydalanuvchini yo'naltirish
    const fallback =
      `🤔 *Tushunmadim...*\n\n` +
      `Iltimos, quyidagi *menyu tugmalaridan* birini tanlang:\n\n` +
      `🍔 Burger post | ☕ Coffee post\n` +
      `💪 Fitness post | 📚 Ingliz tili\n` +
      `🚗 Avto kontent | 🛍 Do'kon posti\n` +
      `💡 Kontent idea\n\n` +
      `_Yoki /start buyrug'ini yuboring._`;

    bot.sendMessage(chatId, fallback, {
      parse_mode: "Markdown",
      ...mainMenu,
    });
  }
});

// ============================================================
//  ⚠️ XATO BOSHQARISH
// ============================================================
bot.on("polling_error", (error) => {
  console.error("❌ Polling xatosi:", error.message);
});

// ============================================================
//  🚀 BOT ISHGA TUSHDI
// ============================================================
console.log("✅ Postifly AI bot muvaffaqiyatli ishga tushdi!");
console.log("🤖 AI model:", AI_MODEL);
console.log("📡 Xabarlar kutilmoqda...");
console.log("🛑 To'xtatish uchun: Ctrl + C\n");

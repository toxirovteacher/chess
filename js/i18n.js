// All visible text, in English and Uzbek (Latin). Every key must exist in both.
export const DICT = {
  en: {
    brand: "EduNest Chess",
    teacher: "Teacher A'zamjon Toxirov",
    tagline: "Learn chess from your first move to master level.",
    nav_home: "Home", nav_learn: "Learn", nav_puzzles: "Puzzles", nav_play: "Play", nav_review: "Review", nav_profile: "Profile",
    home_hello: "Welcome to EduNest Chess",
    home_continue: "Continue learning", home_start: "Start learning",
    home_next_lesson: "Next lesson: {title}", home_all_done: "Level 1 complete. New levels are coming soon.",
    home_daily: "Puzzle of the day", home_daily_go: "Solve it",
    home_play: "Play the computer", home_play_go: "New game",
    home_stats: "Your progress",
    stat_puzzle_rating: "Puzzle rating", stat_lessons: "Lessons done", stat_games: "Games played", stat_streak: "Puzzle streak",
    learn_title: "Your path to mastery",
    learn_sub: "Six levels, from the first move to strong club play.",
    level: "Level {n}", lv_1: "Pawn", lv_2: "Knight", lv_3: "Bishop", lv_4: "Rook", lv_5: "Queen", lv_6: "King",
    lv_1_goal: "Play a legal game", lv_2_goal: "Win simple positions", lv_3_goal: "Spot tactics",
    lv_4_goal: "Start and finish games well", lv_5_goal: "Make plans", lv_6_goal: "Play like a strong club player",
    coming_soon: "Coming soon",
    lesson_step: "Step {n} of {total}", next: "Next", back: "Back", finish: "Finish",
    lesson_your_move: "Your move", lesson_correct: "Correct!", lesson_wrong: "Not quite. Try again.",
    lesson_done_title: "Lesson complete", lesson_done_stars: "You earned {n} of 3 stars.",
    lesson_next: "Next lesson", lesson_map: "Back to the path",
    pz_title: "Puzzles", pz_your_rating: "Your rating", pz_find: "Find the best move for {side}.",
    pz_white: "White", pz_black: "Black",
    pz_correct: "Correct! Keep going.", pz_solved: "Solved!", pz_wrong: "That's not it.",
    pz_retry: "Try again", pz_solution: "Show solution", pz_next: "Next puzzle", pz_rating_change: "Rating {d}",
    pz_theme_all: "All", pz_theme_mate: "Checkmate", pz_theme_fork: "Forks", pz_theme_pin: "Pins",
    pz_theme_sacrifice: "Sacrifices", pz_theme_endgame: "Endgames",
    pz_puzzle_rating: "Puzzle rating {r}", pz_source: "Puzzles from the free Lichess database",
    play_title: "Play the computer", play_level: "Strength", play_color: "Your colour",
    play_white: "White", play_black: "Black", play_random: "Random", play_start: "Start game",
    play_your_turn: "Your move", play_thinking: "Computer is thinking…",
    play_undo: "Take back", play_hint: "Hint", play_resign: "Resign", play_new: "New game", play_flip: "Flip board",
    play_review: "Review this game", play_loading: "Loading the engine…",
    res_win: "You won!", res_loss: "You lost", res_draw: "Draw",
    why_checkmate: "by checkmate", why_stalemate: "by stalemate", why_repetition: "by threefold repetition",
    why_fifty: "by the 50-move rule", why_material: "by insufficient material", why_resign: "by resignation",
    rv_title: "Game review", rv_paste: "Paste a game in PGN format, or review your last game.",
    rv_last: "Review my last game", rv_analyse: "Analyse", rv_progress: "Analysing move {n} of {total}…",
    rv_bad_pgn: "That doesn't look like a valid PGN game.", rv_no_games: "You haven't played a game yet.",
    rv_best: "Best", rv_good: "Good", rv_inaccuracy: "Inaccuracy", rv_mistake: "Mistake", rv_blunder: "Blunder",
    rv_engine_best: "Best was {move}", rv_summary: "{side}: {b} best, {m} mistakes, {x} blunders",
    rv_start: "Start", rv_prev: "Previous", rv_next: "Next", rv_end: "End",
    pr_title: "Profile", pr_language: "Language", pr_history: "Game history", pr_none: "No games yet.",
    pr_vs: "vs computer, level {n}", pr_reset: "Reset my progress", pr_reset_confirm: "Delete all progress on this device?",
    pr_saved_here: "Your progress is saved on this device. Telegram login is coming soon, so it can follow you everywhere.",
    credits_title: "Credits",
    credits_text: "Chess rules by chess.js (BSD licence). Board by cm-chessboard (MIT). Engine: Stockfish (GPL v3, unmodified, source at github.com/official-stockfish/Stockfish). Puzzles from the Lichess database (CC0). Font: Onest (OFL).",
    footer: "EduNest Chess · a project by Teacher A'zamjon Toxirov",
    lang_switch: "O‘zbekcha",
  },
  uz: {
    brand: "EduNest Chess",
    teacher: "O‘qituvchi A'zamjon Toxirov",
    tagline: "Shaxmatni birinchi yurishdan ustalik darajasigacha o‘rganing.",
    nav_home: "Bosh sahifa", nav_learn: "O‘rganish", nav_puzzles: "Masalalar", nav_play: "O‘ynash", nav_review: "Tahlil", nav_profile: "Profil",
    home_hello: "EduNest Chess’ga xush kelibsiz",
    home_continue: "O‘rganishni davom ettirish", home_start: "O‘rganishni boshlash",
    home_next_lesson: "Keyingi dars: {title}", home_all_done: "1-daraja tugadi. Yangi darajalar tez orada.",
    home_daily: "Kun masalasi", home_daily_go: "Yechish",
    home_play: "Kompyuter bilan o‘ynash", home_play_go: "Yangi o‘yin",
    home_stats: "Natijalaringiz",
    stat_puzzle_rating: "Masala reytingi", stat_lessons: "O‘tilgan darslar", stat_games: "O‘ynalgan o‘yinlar", stat_streak: "Ketma-ket yechilgan",
    learn_title: "Ustalik sari yo‘lingiz",
    learn_sub: "Birinchi yurishdan kuchli klub o‘yinchisigacha — olti daraja.",
    level: "{n}-daraja", lv_1: "Piyoda", lv_2: "Ot", lv_3: "Fil", lv_4: "Rux", lv_5: "Farzin", lv_6: "Shoh",
    lv_1_goal: "Qoidaga muvofiq o‘ynash", lv_2_goal: "Oddiy pozitsiyalarda yutish", lv_3_goal: "Taktikani ko‘rish",
    lv_4_goal: "O‘yinni yaxshi boshlash va tugatish", lv_5_goal: "Reja tuzish", lv_6_goal: "Kuchli klub o‘yinchisidek o‘ynash",
    coming_soon: "Tez orada",
    lesson_step: "{total} qadamdan {n}-qadam", next: "Keyingi", back: "Orqaga", finish: "Tugatish",
    lesson_your_move: "Sizning yurishingiz", lesson_correct: "To‘g‘ri!", lesson_wrong: "Unday emas. Yana urinib ko‘ring.",
    lesson_done_title: "Dars tugadi", lesson_done_stars: "Siz 3 ta yulduzdan {n} tasini oldingiz.",
    lesson_next: "Keyingi dars", lesson_map: "Yo‘lga qaytish",
    pz_title: "Masalalar", pz_your_rating: "Reytingingiz", pz_find: "{side} uchun eng yaxshi yurishni toping.",
    pz_white: "Oqlar", pz_black: "Qoralar",
    pz_correct: "To‘g‘ri! Davom eting.", pz_solved: "Yechildi!", pz_wrong: "Bu emas.",
    pz_retry: "Qayta urinish", pz_solution: "Yechimni ko‘rsatish", pz_next: "Keyingi masala", pz_rating_change: "Reyting {d}",
    pz_theme_all: "Hammasi", pz_theme_mate: "Mot", pz_theme_fork: "Ikki tomonlama hujum", pz_theme_pin: "Bog‘lash",
    pz_theme_sacrifice: "Qurbon berish", pz_theme_endgame: "Endshpil",
    pz_puzzle_rating: "Masala reytingi {r}", pz_source: "Masalalar bepul Lichess bazasidan olingan",
    play_title: "Kompyuter bilan o‘ynash", play_level: "Kuchi", play_color: "Rangingiz",
    play_white: "Oq", play_black: "Qora", play_random: "Tasodifiy", play_start: "O‘yinni boshlash",
    play_your_turn: "Sizning yurishingiz", play_thinking: "Kompyuter o‘ylayapti…",
    play_undo: "Yurishni qaytarish", play_hint: "Maslahat", play_resign: "Taslim bo‘lish", play_new: "Yangi o‘yin", play_flip: "Taxtani aylantirish",
    play_review: "Bu o‘yinni tahlil qilish", play_loading: "Dvigatel yuklanmoqda…",
    res_win: "Siz yutdingiz!", res_loss: "Siz yutqazdingiz", res_draw: "Durang",
    why_checkmate: "mot bilan", why_stalemate: "pat bilan", why_repetition: "uch marta takrorlanish bilan",
    why_fifty: "50 yurish qoidasi bilan", why_material: "kuch yetarli emasligi sababli", why_resign: "taslim bo‘lish bilan",
    rv_title: "O‘yin tahlili", rv_paste: "PGN formatidagi o‘yinni joylang yoki oxirgi o‘yiningizni tahlil qiling.",
    rv_last: "Oxirgi o‘yinimni tahlil qilish", rv_analyse: "Tahlil qilish", rv_progress: "{total} yurishdan {n}-yurish tahlil qilinmoqda…",
    rv_bad_pgn: "Bu to‘g‘ri PGN o‘yinga o‘xshamaydi.", rv_no_games: "Siz hali o‘yin o‘ynamagansiz.",
    rv_best: "Eng yaxshi", rv_good: "Yaxshi", rv_inaccuracy: "Noaniqlik", rv_mistake: "Xato", rv_blunder: "Qo‘pol xato",
    rv_engine_best: "Eng yaxshisi {move} edi", rv_summary: "{side}: {b} eng yaxshi, {m} xato, {x} qo‘pol xato",
    rv_start: "Boshi", rv_prev: "Oldingi", rv_next: "Keyingi", rv_end: "Oxiri",
    pr_title: "Profil", pr_language: "Til", pr_history: "O‘yinlar tarixi", pr_none: "Hali o‘yinlar yo‘q.",
    pr_vs: "kompyuterga qarshi, {n}-daraja", pr_reset: "Natijalarimni o‘chirish", pr_reset_confirm: "Bu qurilmadagi barcha natijalar o‘chirilsinmi?",
    pr_saved_here: "Natijalaringiz shu qurilmada saqlanadi. Tez orada Telegram orqali kirish qo‘shiladi va ular hamma joyda siz bilan bo‘ladi.",
    credits_title: "Mualliflar",
    credits_text: "Shaxmat qoidalari: chess.js (BSD litsenziyasi). Taxta: cm-chessboard (MIT). Dvigatel: Stockfish (GPL v3, o‘zgartirilmagan, manba kodi github.com/official-stockfish/Stockfish). Masalalar: Lichess bazasi (CC0). Shrift: Onest (OFL).",
    footer: "EduNest Chess · O‘qituvchi A'zamjon Toxirov loyihasi",
    lang_switch: "English",
  },
};

let lang = "en";
const listeners = new Set();

export function setLang(l) {
  if (!DICT[l] || l === lang) return;
  lang = l;
  document.documentElement.lang = l;
  listeners.forEach((fn) => fn(l));
}
export const getLang = () => lang;
export const onLang = (fn) => (listeners.add(fn), () => listeners.delete(fn));

export function t(key, vars = {}) {
  const s = DICT[lang][key] ?? DICT.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

// Pick the current language from a bilingual object {en, uz}.
export const tr = (obj) => (obj ? obj[lang] ?? obj.en : "");

/* ============================================================
   ARISE — app.js
   Main application logic
   ============================================================ */

// ============================================================
// STATE & CONSTANTS
// ============================================================

const QUOTES = [
  "La discipline est le pont entre les objectifs et l'accomplissement.",
  "Chaque répétition, chaque page, chaque repas — c'est une victoire silencieuse.",
  "Les weak men ont des excuses. Les strong men ont des systèmes.",
  "Arise. Le monde ne t'attend pas.",
  "Personne ne viendra te sauver. Sauve-toi toi-même.",
  "La douleur d'aujourd'hui est la force de demain.",
  "Tu n'es pas ce que tu ressens. Tu es ce que tu fais.",
  "Domaine par domaine, jour par jour.",
  "L'élite ne se repose pas — elle récupère, puis recommence.",
  "Un niveau de plus. Un jour de plus. Sans relâche.",
];

const SPLIT_DATA = [
  {
    type: 'push',
    label: 'PUSH',
    desc: 'Poitrine · Épaules · Triceps',
    exercises: ['Bench Press', 'Overhead Press', 'Incline DB Press', 'Lateral Raises', 'Tricep Pushdown', 'Skull Crushers'],
    xp: 100,
  },
  {
    type: 'pull',
    label: 'PULL',
    desc: 'Dos · Biceps · Trapèzes',
    exercises: ['Deadlift', 'Barbell Row', 'Pull-Ups', 'Face Pulls', 'Curl Barre', 'Hammer Curl'],
    xp: 100,
  },
  {
    type: 'legs',
    label: 'LEGS',
    desc: 'Quadriceps · Ischio · Mollets',
    exercises: ['Squat', 'Romanian Deadlift', 'Leg Press', 'Leg Curl', 'Leg Extension', 'Calf Raises'],
    xp: 100,
  },
  {
    type: 'arnold',
    label: 'ARNOLD',
    desc: 'Full Body · Arnold Split',
    exercises: ['Arnold Press', 'Chest + Back superset', 'Épaules + Bras', 'Volume élevé', 'Force + Pump', 'Finisher cardio'],
    xp: 120,
  },
];

const WEEK_DAYS = ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'];
const WEEK_SPLIT = ['Push', 'Pull', 'Legs', 'Push', 'Pull', 'Legs', 'Rest'];

const XP_PER_LEVEL_BASE = 100;
const XP_SCALE = 1.4; // each level needs more XP

const RANKS = [
  { min: 1,  max: 9,  rank: 'E', color: '#94a3b8' },
  { min: 10, max: 19, rank: 'D', color: '#38bdf8' },
  { min: 20, max: 39, rank: 'C', color: '#10b981' },
  { min: 40, max: 59, rank: 'B', color: '#a855f7' },
  { min: 60, max: 79, rank: 'A', color: '#f59e0b' },
  { min: 80, max: Infinity, rank: 'S', color: '#ef4444' },
];

// Default state
const DEFAULT_STATE = {
  xp: 0,
  level: 1,
  streak: 0,
  lastActiveDate: null,
  dayXP: 0,
  foods: [],          // today's food log
  workoutsThisWeek: [], // array of weekday indices done
  prs: [],
  quests: [],
  pomodoro: {
    sessionsToday: 0,
    minutesToday: 0,
    xpToday: 0,
  },
  history: {
    calories: [],     // last 7 days [{date, val}]
    protein: [],
    study: [],
    xp: [],
  },
  discipline: {
    cells: [],        // last 30 days [{date, level}]
  },
};

// ============================================================
// LOAD / SAVE STATE
// ============================================================

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem('arise_state');
    if (raw) {
      const s = JSON.parse(raw);
      return Object.assign({}, DEFAULT_STATE, s);
    }
  } catch(e) {}
  return Object.assign({}, DEFAULT_STATE);
}

function saveState() {
  try {
    localStorage.setItem('arise_state', JSON.stringify(state));
  } catch(e) {}
}

// ============================================================
// XP / LEVEL SYSTEM
// ============================================================

/** XP needed to go from level N to level N+1 */
function xpForLevel(level) {
  return Math.floor(XP_PER_LEVEL_BASE * Math.pow(XP_SCALE, level - 1));
}

/** Total XP accumulated at start of a level */
function totalXpForLevel(level) {
  let total = 0;
  for (let i = 1; i < level; i++) total += xpForLevel(i);
  return total;
}

function getRankForLevel(level) {
  for (const r of RANKS) {
    if (level >= r.min && level <= r.max) return r;
  }
  return RANKS[RANKS.length - 1];
}

function computeLevelFromXP(totalXP) {
  let level = 1;
  let accumulated = 0;
  while (true) {
    const needed = xpForLevel(level);
    if (accumulated + needed > totalXP) break;
    accumulated += needed;
    level++;
    if (level > 999) break;
  }
  return level;
}

let xpSpamTimer = null;
let pendingXP = 0;

/**
 * Add XP — anti-spam batches rapid gains
 */
function gainXP(amount, label = null) {
  state.xp += amount;
  state.dayXP = (state.dayXP || 0) + amount;

  const oldLevel = state.level;
  state.level = computeLevelFromXP(state.xp);

  saveState();
  updateDashboard();

  // Batch XP popups
  pendingXP += amount;
  clearTimeout(xpSpamTimer);
  xpSpamTimer = setTimeout(() => {
    showXPPopup(`+${pendingXP} XP`);
    pendingXP = 0;
  }, 300);

  if (state.level > oldLevel) {
    setTimeout(() => showLevelUp(state.level), 700);
  }
}

function showXPPopup(text) {
  const el = document.getElementById('xp-popup');
  el.textContent = text;
  el.classList.remove('hidden');
  void el.offsetWidth; // force reflow
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  setTimeout(() => el.classList.add('hidden'), 2000);
}

function showLevelUp(level) {
  const overlay = document.getElementById('levelup-overlay');
  document.getElementById('levelup-number').textContent = level;
  const rank = getRankForLevel(level);
  document.getElementById('levelup-rank').textContent = 'RANG ' + rank.rank;
  overlay.classList.remove('hidden');
  playLevelUpSound();
}

function closeLevelUp() {
  document.getElementById('levelup-overlay').classList.add('hidden');
}

// ============================================================
// STREAK & DISCIPLINE
// ============================================================

function checkStreak() {
  const today = todayStr();
  if (state.lastActiveDate !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yStr = yesterday.toISOString().split('T')[0];
    if (state.lastActiveDate === yStr) {
      state.streak = (state.streak || 0) + 1;
    } else if (state.lastActiveDate !== today) {
      if (state.lastActiveDate) state.streak = 0;
    }
    state.lastActiveDate = today;
    state.dayXP = 0;
    state.foods = [];
    state.workoutsThisWeek = isMonday() ? [] : (state.workoutsThisWeek || []);
    state.pomodoro = { sessionsToday: 0, minutesToday: 0, xpToday: 0 };
    saveState();
  }
}

function isMonday() {
  return new Date().getDay() === 1;
}

function todayStr() {
  return new Date().toISOString().split('T')[0];
}

function computeDisciplineScore() {
  let score = 0;
  let total = 0;

  // Nutrition (calories within range)
  const totalKcal = state.foods.reduce((s, f) => s + (f.kcal || 0), 0);
  total += 33;
  if (totalKcal >= 2100 && totalKcal <= 2300) score += 33;
  else if (totalKcal >= 1800) score += 15;

  // Workout done today
  const todayIdx = (new Date().getDay() + 6) % 7; // Mon=0
  total += 34;
  if ((state.workoutsThisWeek || []).includes(todayIdx)) score += 34;

  // Study sessions
  total += 33;
  const sessions = state.pomodoro.sessionsToday || 0;
  if (sessions >= 4) score += 33;
  else if (sessions >= 2) score += 20;
  else if (sessions >= 1) score += 10;

  return Math.round((score / total) * 100);
}

// ============================================================
// NAVIGATION
// ============================================================

function navigate(section, el) {
  // Sections
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.getElementById('section-' + section).classList.add('active');

  // Sidebar
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  if (el) el.classList.add('active');
  else {
    document.querySelectorAll('.nav-item').forEach(n => {
      if (n.dataset.section === section) n.classList.add('active');
    });
  }

  // Mobile
  document.querySelectorAll('.mob-icon').forEach(m => m.classList.remove('active'));
  document.querySelectorAll('.mob-icon').forEach(m => {
    if (m.dataset.section === section) m.classList.add('active');
  });

  if (section === 'stats') initCharts();
}

// ============================================================
// DASHBOARD UPDATE
// ============================================================

function updateDashboard() {
  const level = state.level;
  const rank = getRankForLevel(level);

  // Level & rank
  document.getElementById('level-display').textContent = level;
  document.getElementById('rank-display').textContent = rank.rank;
  document.getElementById('rank-text-display').textContent = 'RANG ' + rank.rank;
  document.getElementById('total-xp-display').textContent = state.xp + ' XP';

  // XP bar
  const startXP = totalXpForLevel(level);
  const endXP   = startXP + xpForLevel(level);
  const current  = state.xp - startXP;
  const needed   = endXP - startXP;
  const pct      = Math.min(100, Math.max(0, (current / needed) * 100));

  document.getElementById('xp-bar-fill').style.width = pct + '%';
  document.getElementById('xp-fraction').textContent = current + ' / ' + needed;

  // XP ring
  const circumference = 2 * Math.PI * 45;
  const dashArray = (pct / 100) * circumference;
  const ring = document.getElementById('xp-ring');
  if (ring) ring.style.strokeDasharray = dashArray + ' ' + circumference;

  // Sidebar
  document.getElementById('sidebar-level').textContent = 'LVL ' + level;
  document.getElementById('sidebar-xp-bar').style.width = pct + '%';
  document.getElementById('sidebar-rank-badge').textContent = rank.rank;

  // Streak
  document.getElementById('streak-display').textContent = state.streak || 0;

  // Day XP
  document.getElementById('day-xp-display').textContent = state.dayXP || 0;

  // Discipline
  const disc = computeDisciplineScore();
  document.getElementById('discipline-score').textContent = disc + '%';

  // Date
  const d = new Date();
  document.getElementById('date-display').textContent = d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });

  // Overview bars
  const totalKcal = state.foods.reduce((s, f) => s + (f.kcal || 0), 0);
  const kcalPct = Math.min(100, (totalKcal / 2200) * 100);
  document.getElementById('ov-nut-bar').style.width = kcalPct + '%';
  document.getElementById('ov-nut-badge').textContent = Math.round(kcalPct) + '%';
  document.getElementById('ov-nut-text').textContent = totalKcal + ' / 2200 kcal';

  const sessions = state.workoutsThisWeek ? state.workoutsThisWeek.length : 0;
  const fitPct = Math.min(100, (sessions / 6) * 100);
  document.getElementById('ov-fit-bar').style.width = fitPct + '%';
  document.getElementById('ov-fit-badge').textContent = sessions + '/6';

  const studyMin = state.pomodoro.minutesToday || 0;
  const studyPct = Math.min(100, (studyMin / 100) * 100);
  document.getElementById('ov-study-bar').style.width = studyPct + '%';
  document.getElementById('ov-study-badge').textContent = (state.pomodoro.sessionsToday || 0) + ' session(s)';
  document.getElementById('ov-study-text').textContent = studyMin + ' min étudiées';

  // Quote
  document.getElementById('daily-quote').textContent = '"' + QUOTES[Math.floor(Math.random() * QUOTES.length)] + '"';
}

// ============================================================
// NUTRITION
// ============================================================

function addFood() {
  const name  = document.getElementById('food-name').value.trim();
  const kcal  = parseFloat(document.getElementById('food-kcal').value) || 0;
  const prot  = parseFloat(document.getElementById('food-prot').value) || 0;
  const carb  = parseFloat(document.getElementById('food-carb').value) || 0;
  const fat   = parseFloat(document.getElementById('food-fat').value) || 0;
  const water = parseFloat(document.getElementById('food-water').value) || 0;

  if (!name) { showToast('⚠ Entre un nom d\'aliment'); return; }
  if (kcal === 0 && prot === 0 && carb === 0 && fat === 0 && water === 0) {
    showToast('⚠ Entre au moins une valeur nutritive'); return;
  }

  state.foods.push({ id: Date.now(), name, kcal, prot, carb, fat, water });
  saveState();

  // Clear inputs
  ['food-name','food-kcal','food-prot','food-carb','food-fat','food-water'].forEach(id => {
    document.getElementById(id).value = '';
  });

  renderFoodLog();
  updateNutritionUI();
  checkNutritionBonuses();
  updateDashboard();
}

function removeFood(id) {
  state.foods = state.foods.filter(f => f.id !== id);
  saveState();
  renderFoodLog();
  updateNutritionUI();
  updateDashboard();
}

function renderFoodLog() {
  const log = document.getElementById('food-log');
  if (!state.foods.length) {
    log.innerHTML = '<p style="color:var(--text-muted);font-size:13px;text-align:center;padding:16px;">Aucun aliment ajouté</p>';
    return;
  }
  log.innerHTML = state.foods.map(f => `
    <div class="food-entry">
      <span class="food-entry-name">${f.name}</span>
      <div style="display:flex;gap:12px;align-items:center;">
        <span class="food-entry-kcal">${f.kcal} kcal</span>
        <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted)">P:${f.prot}g G:${f.carb}g L:${f.fat}g</span>
        <button class="food-entry-delete" onclick="removeFood(${f.id})">✕</button>
      </div>
    </div>
  `).join('');
}

function updateNutritionUI() {
  const totKcal  = state.foods.reduce((s,f) => s + (f.kcal  || 0), 0);
  const totProt  = state.foods.reduce((s,f) => s + (f.prot  || 0), 0);
  const totCarb  = state.foods.reduce((s,f) => s + (f.carb  || 0), 0);
  const totFat   = state.foods.reduce((s,f) => s + (f.fat   || 0), 0);
  const totWater = state.foods.reduce((s,f) => s + (f.water || 0), 0);

  // Circle
  const circ = 2 * Math.PI * 85;
  const calPct = Math.min(1, totKcal / 2200);
  const ring = document.getElementById('cal-ring');
  if (ring) ring.style.strokeDasharray = (calPct * circ) + ' ' + circ;

  document.getElementById('cal-display').textContent = totKcal;

  // Macros
  document.getElementById('prot-val').textContent = totProt + 'g';
  document.getElementById('carb-val').textContent = totCarb + 'g';
  document.getElementById('fat-val').textContent  = totFat  + 'g';
  document.getElementById('water-val').textContent = (totWater / 1000).toFixed(1) + 'L';

  setBar('prot-bar', totProt, 180);
  setBar('carb-bar', totCarb, 250);
  setBar('fat-bar',  totFat,   70);
  setBar('water-bar', totWater, 3000);
}

function setBar(id, val, max) {
  const el = document.getElementById(id);
  if (el) el.style.width = Math.min(100, (val / max) * 100) + '%';
}

let nutritionBonusGiven = { calories: false, protein: false };

function checkNutritionBonuses() {
  const totKcal = state.foods.reduce((s,f) => s + (f.kcal || 0), 0);
  const totProt = state.foods.reduce((s,f) => s + (f.prot || 0), 0);

  if (!nutritionBonusGiven.calories && totKcal >= 2100 && totKcal <= 2300) {
    gainXP(40, 'Objectif calorique atteint');
    showToast('🍗 Objectif calorique atteint! +40 XP');
    nutritionBonusGiven.calories = true;
  }

  if (!nutritionBonusGiven.protein && totProt >= 180) {
    gainXP(50, 'Objectif protéines atteint');
    showToast('💪 Objectif protéines atteint! +50 XP');
    nutritionBonusGiven.protein = true;
  }
}

// ============================================================
// FITNESS
// ============================================================

function buildSplitCards() {
  const grid = document.getElementById('split-grid');
  grid.innerHTML = SPLIT_DATA.map(s => `
    <div class="split-card ${s.type}">
      <div class="split-card-header">
        <span class="split-type">${s.label}</span>
        <span class="split-xp">+${s.xp} XP</span>
      </div>
      <p style="font-family:var(--font-display);font-size:12px;letter-spacing:1.5px;color:var(--text-dim);margin-bottom:10px;">${s.desc}</p>
      <div class="split-exercises">
        ${s.exercises.map(e => '· ' + e).join('<br>')}
      </div>
      <button class="split-done-btn" id="split-btn-${s.type}" onclick="completeWorkout('${s.type}', ${s.xp})">
        ✓ SÉANCE TERMINÉE
      </button>
    </div>
  `).join('');
}

let workoutBonusGiven = {};

function completeWorkout(type, xp) {
  if (workoutBonusGiven[type]) { showToast('✓ Séance déjà comptée'); return; }

  workoutBonusGiven[type] = true;
  const btn = document.getElementById('split-btn-' + type);
  if (btn) { btn.classList.add('completed'); btn.textContent = '✓ TERMINÉ'; }

  const todayIdx = (new Date().getDay() + 6) % 7;
  if (!state.workoutsThisWeek) state.workoutsThisWeek = [];
  if (!state.workoutsThisWeek.includes(todayIdx)) {
    state.workoutsThisWeek.push(todayIdx);
  }

  gainXP(xp, 'Séance ' + type);
  showToast('🔥 Séance terminée ! +' + xp + ' XP');
  buildWeekCalendar();
  saveState();

  // 7-day streak bonus
  if ((state.workoutsThisWeek || []).length >= 6) {
    setTimeout(() => {
      gainXP(200, 'Bonus semaine complète');
      showToast('⚡ BONUS SEMAINE COMPLÈTE ! +200 XP');
    }, 800);
  }

  updateDashboard();
}

function buildWeekCalendar() {
  const cal = document.getElementById('week-calendar');
  const today = (new Date().getDay() + 6) % 7; // Mon=0
  const done = state.workoutsThisWeek || [];

  cal.innerHTML = WEEK_DAYS.map((day, i) => `
    <div class="day-cell ${done.includes(i) ? 'done' : ''} ${i === today ? 'today' : ''}">
      <span class="day-label">${day}</span>
      <span class="day-type">${WEEK_SPLIT[i]}</span>
      <span class="day-check">${done.includes(i) ? '✓' : (i === today ? '●' : '○')}</span>
    </div>
  `).join('');
}

function addPR() {
  const exercise = document.getElementById('pr-exercise').value.trim();
  const weight   = parseFloat(document.getElementById('pr-weight').value) || 0;
  const reps     = parseInt(document.getElementById('pr-reps').value) || 1;

  if (!exercise) { showToast('⚠ Entre un exercice'); return; }
  if (!weight)   { showToast('⚠ Entre un poids'); return; }

  // Check if it's actually a new PR
  const existing = (state.prs || []).find(p => p.exercise.toLowerCase() === exercise.toLowerCase());
  const isNewPR  = !existing || weight > existing.weight;

  if (!state.prs) state.prs = [];

  // Update or add
  if (existing) {
    if (isNewPR) {
      existing.weight = weight;
      existing.reps   = reps;
      existing.date   = todayStr();
      existing.isNew  = true;
    }
  } else {
    state.prs.unshift({ id: Date.now(), exercise, weight, reps, date: todayStr(), isNew: true });
  }

  saveState();
  renderPRList();

  document.getElementById('pr-exercise').value = '';
  document.getElementById('pr-weight').value   = '';
  document.getElementById('pr-reps').value     = '';

  if (isNewPR) {
    gainXP(150, 'Nouveau PR');
    showToast('🏆 NOUVEAU PR ! +150 XP');
  } else {
    showToast('ℹ PR inférieur au record existant');
  }
}

function renderPRList() {
  const list = document.getElementById('pr-list');
  if (!(state.prs || []).length) {
    list.innerHTML = '<p style="color:var(--text-muted);font-size:13px;text-align:center;padding:16px;">Aucun PR enregistré</p>';
    return;
  }
  list.innerHTML = state.prs.map(p => `
    <div class="pr-entry">
      <span class="pr-name">${p.exercise}</span>
      <div style="display:flex;gap:10px;align-items:center;">
        ${p.isNew ? '<span class="pr-new-badge">NEW PR</span>' : ''}
        <span class="pr-weight">${p.weight}kg × ${p.reps}</span>
        <span style="font-family:var(--font-mono);font-size:10px;color:var(--text-muted)">${p.date || ''}</span>
      </div>
    </div>
  `).join('');
}

// ============================================================
// POMODORO
// ============================================================

let pomoState = {
  isRunning: false,
  isFocus: true,
  timeLeft: 0,
  totalTime: 0,
  interval: null,
  sessionNum: 1,
};

function pomoGetFocusMin() { return parseInt(document.getElementById('pomo-focus-min').value) || 25; }
function pomoGetBreakMin() { return parseInt(document.getElementById('pomo-break-min').value) || 5; }

function pomoReset() {
  clearInterval(pomoState.interval);
  pomoState.isRunning = false;
  pomoState.isFocus = true;
  pomoState.timeLeft = pomoGetFocusMin() * 60;
  pomoState.totalTime = pomoState.timeLeft;
  pomoState.sessionNum = 1;
  updatePomoUI();
  document.getElementById('pomo-start-btn').textContent = '▶ START';
}

function pomoPause() {
  if (pomoState.isRunning) {
    clearInterval(pomoState.interval);
    pomoState.isRunning = false;
    document.getElementById('pomo-start-btn').textContent = '▶ REPRENDRE';
  } else {
    if (pomoState.timeLeft === 0) pomoReset();
    pomoState.isRunning = true;
    document.getElementById('pomo-start-btn').textContent = '⏸ PAUSE';
    pomoState.interval = setInterval(pomoTick, 1000);
  }
}

function pomoTick() {
  if (pomoState.timeLeft > 0) {
    pomoState.timeLeft--;
    updatePomoUI();
  } else {
    // Timer ended
    clearInterval(pomoState.interval);
    pomoState.isRunning = false;

    if (pomoState.isFocus) {
      // Focus session completed
      state.pomodoro.sessionsToday = (state.pomodoro.sessionsToday || 0) + 1;
      state.pomodoro.minutesToday  = (state.pomodoro.minutesToday  || 0) + pomoGetFocusMin();
      state.pomodoro.xpToday       = (state.pomodoro.xpToday       || 0) + 35;

      gainXP(35, 'Session Pomodoro');
      showToast('🎯 Session terminée ! +35 XP');
      playPomoSound();
      updateStudyUI();
      saveState();

      // Bonus: 4 sessions
      if (state.pomodoro.sessionsToday % 4 === 0) {
        setTimeout(() => {
          gainXP(75, 'Bonus focus 4 sessions');
          showToast('⚡ BONUS FOCUS × 4 ! +75 XP');
        }, 600);
      }

      // Switch to break
      pomoState.isFocus = false;
      pomoState.timeLeft = pomoGetBreakMin() * 60;
      pomoState.totalTime = pomoState.timeLeft;
      pomoState.sessionNum++;
    } else {
      // Break ended — back to focus
      pomoState.isFocus = true;
      pomoState.timeLeft = pomoGetFocusMin() * 60;
      pomoState.totalTime = pomoState.timeLeft;
    }

    pomoState.isRunning = true;
    document.getElementById('pomo-start-btn').textContent = '⏸ PAUSE';
    pomoState.interval = setInterval(pomoTick, 1000);
    updatePomoUI();
    updateDashboard();
  }
}

function updatePomoUI() {
  const min = Math.floor(pomoState.timeLeft / 60).toString().padStart(2, '0');
  const sec = (pomoState.timeLeft % 60).toString().padStart(2, '0');
  document.getElementById('pomo-time').textContent = `${min}:${sec}`;
  document.getElementById('pomo-mode-label').textContent = pomoState.isFocus ? 'FOCUS' : 'BREAK';
  document.getElementById('pomo-session-count').textContent = 'Session ' + pomoState.sessionNum;

  // Ring
  const pct = pomoState.totalTime > 0 ? pomoState.timeLeft / pomoState.totalTime : 1;
  const circ = 2 * Math.PI * 100;
  const ring = document.getElementById('pomo-ring');
  if (ring) ring.style.strokeDasharray = (pct * circ) + ' ' + circ;
}

function updateStudyUI() {
  const min = state.pomodoro.minutesToday || 0;
  const sessions = state.pomodoro.sessionsToday || 0;
  const xp = state.pomodoro.xpToday || 0;
  document.getElementById('study-time-today').textContent = min + ' min';
  document.getElementById('study-sessions-today').textContent = sessions;
  document.getElementById('study-xp-today').textContent = xp + ' XP';
}

// ============================================================
// QUESTS
// ============================================================

let currentFilter = 'all';

function addQuest() {
  const title    = document.getElementById('quest-title').value.trim();
  const desc     = document.getElementById('quest-desc').value.trim();
  const type     = document.getElementById('quest-type').value;
  const diff     = document.getElementById('quest-diff').value;
  const deadline = document.getElementById('quest-deadline').value;
  const xp       = parseInt(document.getElementById('quest-xp').value) || 50;

  if (!title) { showToast('⚠ Entre un titre de quête'); return; }

  if (!state.quests) state.quests = [];
  state.quests.unshift({ id: Date.now(), title, desc, type, diff, deadline, xp, completed: false });

  saveState();
  renderQuests();

  document.getElementById('quest-title').value = '';
  document.getElementById('quest-desc').value  = '';
  document.getElementById('quest-deadline').value = '';
}

function completeQuest(id) {
  const q = (state.quests || []).find(q => q.id === id);
  if (!q || q.completed) return;

  q.completed = true;
  saveState();

  // Visual feedback
  const card = document.querySelector(`.quest-card[data-id="${id}"]`);
  if (card) {
    card.classList.add('completing');
    setTimeout(() => renderQuests(), 600);
  } else {
    renderQuests();
  }

  gainXP(q.xp, 'Quête complétée');
  showToast(`⚔ Quête complétée ! +${q.xp} XP`);
  updateDashboard();
}

function deleteQuest(id) {
  state.quests = (state.quests || []).filter(q => q.id !== id);
  saveState();
  renderQuests();
}

function filterQuests(filter, btn) {
  currentFilter = filter;
  document.querySelectorAll('.quest-tab').forEach(t => t.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderQuests();
}

function renderQuests() {
  const list = document.getElementById('quests-list');
  let quests = state.quests || [];

  if (currentFilter !== 'all') quests = quests.filter(q => q.type === currentFilter);

  if (!quests.length) {
    list.innerHTML = '<p style="color:var(--text-muted);font-size:13px;text-align:center;padding:24px;">Aucune quête — crée ta première mission.</p>';
    return;
  }

  list.innerHTML = quests.map(q => `
    <div class="quest-card ${q.completed ? 'completed' : ''}" data-type="${q.type}" data-id="${q.id}">
      <div class="quest-header">
        <span class="quest-title-text">${escapeHtml(q.title)}</span>
        <div class="quest-badges">
          <span class="quest-type-badge badge-${q.type}">${typeLabel(q.type)}</span>
          <span class="quest-diff-badge diff-${q.diff}">${diffLabel(q.diff)}</span>
        </div>
      </div>
      ${q.desc ? `<p class="quest-desc">${escapeHtml(q.desc)}</p>` : ''}
      <div class="quest-footer">
        <span class="quest-xp">⚡ ${q.xp} XP</span>
        ${q.deadline ? `<span class="quest-deadline">📅 ${q.deadline}</span>` : ''}
        <div style="display:flex;gap:8px;margin-left:auto;">
          <button class="quest-complete-btn ${q.completed ? 'done' : ''}"
            onclick="${q.completed ? '' : `completeQuest(${q.id})`}">
            ${q.completed ? '✓ TERMINÉE' : '◆ COMPLÉTER'}
          </button>
          <button class="quest-delete-btn" onclick="deleteQuest(${q.id})">✕</button>
        </div>
      </div>
    </div>
  `).join('');
}

function typeLabel(t) { return { daily: 'QUOTIDIENNE', important: 'IMPORTANTE', boss: 'BOSS FIGHT' }[t] || t; }
function diffLabel(d) { return { easy: 'FACILE', medium: 'MOYEN', hard: 'DIFFICILE', legendary: 'LÉGENDAIRE' }[d] || d; }

// ============================================================
// STATS & CHARTS
// ============================================================

let chartsInit = false;
let chartInstances = {};

function initCharts() {
  if (chartsInit) {
    // Destroy and re-render to update data
    Object.values(chartInstances).forEach(c => c.destroy());
    chartInstances = {};
    chartsInit = false;
  }

  const days = getLast7Days();
  const history = state.history || {};

  const calData  = fillHistory(history.calories || [], days);
  const protData = fillHistory(history.protein  || [], days);
  const studyData= fillHistory(history.study    || [], days);
  const xpData   = fillHistory(history.xp       || [], days);

  const chartDefaults = {
    responsive: true,
    maintainAspectRatio: true,
    plugins: { legend: { display: false } },
    scales: {
      x: { ticks: { color: '#7b83a4', font: { family: 'Share Tech Mono', size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
      y: { ticks: { color: '#7b83a4', font: { family: 'Share Tech Mono', size: 10 } }, grid: { color: 'rgba(255,255,255,0.04)' } },
    },
  };

  chartInstances.cal = new Chart(document.getElementById('chart-calories'), {
    type: 'bar',
    data: {
      labels: days.map(d => d.slice(5)),
      datasets: [{ data: calData, backgroundColor: 'rgba(245,158,11,0.5)', borderColor: '#f59e0b', borderWidth: 1, borderRadius: 4 }],
    },
    options: { ...chartDefaults, scales: { ...chartDefaults.scales, y: { ...chartDefaults.scales.y, suggestedMax: 2400 } } },
  });

  chartInstances.prot = new Chart(document.getElementById('chart-protein'), {
    type: 'line',
    data: {
      labels: days.map(d => d.slice(5)),
      datasets: [{
        data: protData,
        borderColor: '#10b981',
        backgroundColor: 'rgba(16,185,129,0.1)',
        fill: true,
        tension: 0.4,
        pointBackgroundColor: '#10b981',
        pointRadius: 4,
      }],
    },
    options: chartDefaults,
  });

  chartInstances.study = new Chart(document.getElementById('chart-study'), {
    type: 'bar',
    data: {
      labels: days.map(d => d.slice(5)),
      datasets: [{ data: studyData, backgroundColor: 'rgba(99,102,241,0.5)', borderColor: '#6366f1', borderWidth: 1, borderRadius: 4 }],
    },
    options: chartDefaults,
  });

  chartInstances.xp = new Chart(document.getElementById('chart-xp'), {
    type: 'line',
    data: {
      labels: days.map(d => d.slice(5)),
      datasets: [{
        data: xpData,
        borderColor: '#a855f7',
        backgroundColor: 'rgba(168,85,247,0.1)',
        fill: true,
        tension: 0.4,
        pointBackgroundColor: '#a855f7',
        pointRadius: 4,
      }],
    },
    options: chartDefaults,
  });

  renderHeatmap();
  chartsInit = true;
}

function getLast7Days() {
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().split('T')[0]);
  }
  return days;
}

function fillHistory(arr, days) {
  return days.map(d => {
    const entry = arr.find(e => e.date === d);
    return entry ? entry.val : 0;
  });
}

function saveToHistory() {
  const today = todayStr();
  const h = state.history || { calories: [], protein: [], study: [], xp: [] };

  const totKcal = state.foods.reduce((s,f) => s + (f.kcal || 0), 0);
  const totProt = state.foods.reduce((s,f) => s + (f.prot || 0), 0);

  function upsert(arr, val) {
    const idx = arr.findIndex(e => e.date === today);
    if (idx >= 0) arr[idx].val = val;
    else arr.push({ date: today, val });
    if (arr.length > 30) arr.shift();
  }

  upsert(h.calories, totKcal);
  upsert(h.protein,  totProt);
  upsert(h.study,    state.pomodoro.minutesToday || 0);
  upsert(h.xp,       state.dayXP || 0);

  state.history = h;
  saveState();
}

function renderHeatmap() {
  const heatmap = document.getElementById('heatmap');
  const cells = state.discipline.cells || [];

  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().split('T')[0]);
  }

  heatmap.innerHTML = days.map(d => {
    const cell = cells.find(c => c.date === d);
    const level = cell ? cell.level : 0;
    return `<div class="heat-cell" data-level="${level}" title="${d}"></div>`;
  }).join('');
}

function updateDisciplineHistory() {
  const today = todayStr();
  const score = computeDisciplineScore();
  let level = 0;
  if (score >= 80) level = 4;
  else if (score >= 60) level = 3;
  else if (score >= 40) level = 2;
  else if (score >= 20) level = 1;

  if (!state.discipline) state.discipline = { cells: [] };
  const cells = state.discipline.cells;
  const idx = cells.findIndex(c => c.date === today);
  if (idx >= 0) cells[idx].level = level;
  else cells.push({ date: today, level });
  if (cells.length > 30) cells.shift();

  state.discipline = { cells };
  saveState();
}

// ============================================================
// SOUND
// ============================================================

function playPomoSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [523, 659, 784, 1047].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.3, ctx.currentTime + i * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.15 + 0.3);
      osc.start(ctx.currentTime + i * 0.15);
      osc.stop(ctx.currentTime + i * 0.15 + 0.3);
    });
  } catch(e) {}
}

function playLevelUpSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const freqs = [523, 659, 784, 880, 1047, 1047, 1319];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = i < 5 ? 'sine' : 'triangle';
      const t = ctx.currentTime + i * 0.1;
      gain.gain.setValueAtTime(0.4, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.start(t);
      osc.stop(t + 0.35);
    });
  } catch(e) {}
}

// ============================================================
// TOAST
// ============================================================

let toastTimer = null;

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  // Reset animation
  toast.style.animation = 'none';
  void toast.offsetWidth;
  toast.style.animation = '';
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 3000);
}

// ============================================================
// SVG GRADIENTS (inject into DOM)
// ============================================================

function injectSVGDefs() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('style', 'position:absolute;width:0;height:0');
  svg.innerHTML = `
    <defs>
      <linearGradient id="xpGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" style="stop-color:#7c3aed"/>
        <stop offset="100%" style="stop-color:#38bdf8"/>
      </linearGradient>
      <linearGradient id="calGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style="stop-color:#f59e0b"/>
        <stop offset="100%" style="stop-color:#f97316"/>
      </linearGradient>
      <linearGradient id="pomoGrad" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" style="stop-color:#7c3aed"/>
        <stop offset="50%" style="stop-color:#a855f7"/>
        <stop offset="100%" style="stop-color:#38bdf8"/>
      </linearGradient>
    </defs>
  `;
  document.body.appendChild(svg);
}

// ============================================================
// UTILITY
// ============================================================

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ============================================================
// DEFAULT QUESTS
// ============================================================

function seedDefaultQuests() {
  if (state.quests && state.quests.length > 0) return;
  state.quests = [
    { id: Date.now() + 1, title: 'Interro Maths', desc: 'Réviser les chapitres 1-4 et faire les exercices', type: 'boss', diff: 'hard', deadline: '', xp: 200, completed: false },
    { id: Date.now() + 2, title: 'PR Bench 100kg', desc: 'Atteindre 100kg au développé couché', type: 'boss', diff: 'legendary', deadline: '', xp: 300, completed: false },
    { id: Date.now() + 3, title: 'Réviser 3h', desc: 'Compléter 4 sessions Pomodoro aujourd\'hui', type: 'daily', diff: 'medium', deadline: '', xp: 80, completed: false },
    { id: Date.now() + 4, title: 'Boire 3L d\'eau', desc: 'Atteindre l\'objectif hydratation quotidien', type: 'daily', diff: 'easy', deadline: '', xp: 20, completed: false },
  ];
  saveState();
}

// ============================================================
// INIT
// ============================================================

function init() {
  injectSVGDefs();
  checkStreak();
  seedDefaultQuests();

  updateDashboard();
  renderFoodLog();
  updateNutritionUI();
  buildSplitCards();
  buildWeekCalendar();
  renderPRList();
  renderQuests();
  updateStudyUI();

  // Pomodoro init
  pomoState.timeLeft = pomoGetFocusMin() * 60;
  pomoState.totalTime = pomoState.timeLeft;
  updatePomoUI();

  // Auto-save history every minute
  setInterval(() => {
    saveToHistory();
    updateDisciplineHistory();
    updateDashboard();
  }, 60000);

  // Save history on load too
  saveToHistory();
  updateDisciplineHistory();

  console.log('[ARISE] Initialized. Current level:', state.level, '| XP:', state.xp);
}

document.addEventListener('DOMContentLoaded', init);

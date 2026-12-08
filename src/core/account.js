// One account shared by every game on the site.
// Firebase (Google sign-in + Firestore) when configured, otherwise local profiles in localStorage.
import { firebaseConfig } from './firebase-config.js';

export const CLOUD = !!firebaseConfig.apiKey;
const LS_PROFILES = 'prh_profiles_v1';
const LS_CURRENT = 'prh_current_v1';
const LS_RECORDS = 'prh_records_v1';

export function defaultData() {
  return {
    coins: 300,
    xp: 0,
    shooter: { inventory: [], equipped: {}, agent: 'volt', kills: 0, deaths: 0, matches: 0, wins: 0, sens: 1, quality: 'auto' },
    chess: { rating: 800, wins: 0, losses: 0, draws: 0, beaten: [], recent: [] },
    racer: { pbs: {}, races: 0 },
    clicker: null,
    golf: { stars: {}, best: {} },
    skyfront: { kills: 0, deaths: 0, bases: 0, wins: 0, sorties: 0, bestStreak: 0, plane: 'f16' },
    createdAt: Date.now(),
  };
}

function deepMerge(base, extra) {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return extra === undefined ? base : extra;
  const out = { ...base };
  for (const k of Object.keys(extra)) {
    out[k] = base && typeof base[k] === 'object' && !Array.isArray(base[k]) && base[k] !== null ? deepMerge(base[k], extra[k]) : extra[k];
  }
  return out;
}

function readLS(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function writeLS(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

const listeners = new Set();
let fb = null; // { auth, db, mods }
let saveTimer = null;

export const Account = {
  user: null,
  data: defaultData(),
  ready: null,

  onChange(cb) { listeners.add(cb); cb(this); return () => listeners.delete(cb); },
  emit() { for (const cb of listeners) cb(this); },

  update(fn) {
    fn(this.data);
    this.emit();
    this.scheduleSave();
  },
  addCoins(n) {
    if (!n) return;
    this.update(d => { d.coins = Math.max(0, Math.round(d.coins + n)); d.xp += Math.max(0, n); });
  },
  spendCoins(n) {
    if (this.data.coins < n) return false;
    this.update(d => { d.coins -= n; });
    return true;
  },

  scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => this.saveNow(), 800);
  },
  async saveNow() {
    clearTimeout(saveTimer);
    if (!this.user) return;
    if (this.user.provider === 'google' && fb) {
      try {
        const { doc, setDoc } = fb.fs;
        await setDoc(doc(fb.db, 'users', this.user.uid), { name: this.user.name, data: JSON.stringify(this.data), updated: Date.now() });
      } catch (e) { console.warn('cloud save failed', e); }
    } else {
      const profiles = readLS(LS_PROFILES, {});
      profiles[this.user.uid] = { name: this.user.name, data: this.data };
      writeLS(LS_PROFILES, profiles);
    }
  },

  // ---------- local profiles ----------
  localProfiles() {
    const p = readLS(LS_PROFILES, {});
    return Object.entries(p).map(([uid, v]) => ({ uid, name: v.name, coins: v.data?.coins ?? 0 }));
  },
  useLocal(uid) {
    const profiles = readLS(LS_PROFILES, {});
    const p = profiles[uid];
    if (!p) return;
    this.user = { uid, name: p.name, provider: 'local', photo: null };
    this.data = deepMerge(defaultData(), p.data);
    writeLS(LS_CURRENT, uid);
    this.emit();
  },
  createLocal(name) {
    name = (name || 'Player').trim().slice(0, 18) || 'Player';
    const uid = 'local_' + Math.random().toString(36).slice(2, 10);
    const profiles = readLS(LS_PROFILES, {});
    profiles[uid] = { name, data: defaultData() };
    writeLS(LS_PROFILES, profiles);
    this.useLocal(uid);
    return uid;
  },
  rename(name) {
    name = (name || '').trim().slice(0, 18);
    if (!name || !this.user) return;
    this.user.name = name;
    this.emit();
    this.saveNow();
  },

  // ---------- Google ----------
  async signInGoogle() {
    if (!CLOUD) throw new Error('not-configured');
    const { GoogleAuthProvider, signInWithPopup } = fb.authMod;
    await signInWithPopup(fb.auth, new GoogleAuthProvider());
  },
  async signOut() {
    await this.saveNow();
    if (this.user?.provider === 'google' && fb) {
      await fb.authMod.signOut(fb.auth);
    }
    try { localStorage.removeItem(LS_CURRENT); } catch {}
    this.user = null;
    this.data = defaultData();
    ensureGuest();
    this.emit();
  },
};

function ensureGuest() {
  const cur = readLS(LS_CURRENT, null);
  const profiles = readLS(LS_PROFILES, {});
  if (cur && profiles[cur]) { Account.useLocal(cur); return; }
  const first = Object.keys(profiles)[0];
  if (first) Account.useLocal(first);
  else Account.createLocal('Guest');
}

async function initFirebase() {
  const [{ initializeApp }, authMod, fs] = await Promise.all([
    import('firebase/app'), import('firebase/auth'), import('firebase/firestore'),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  const db = fs.getFirestore(app);
  fb = { app, auth, db, authMod, fs };
  return new Promise(resolve => {
    let first = true;
    authMod.onAuthStateChanged(auth, async u => {
      if (u) {
        const guestData = Account.user?.provider === 'local' ? Account.data : null;
        Account.user = { uid: u.uid, name: u.displayName || 'Player', photo: u.photoURL, provider: 'google', email: u.email };
        try {
          const snap = await fs.getDoc(fs.doc(db, 'users', u.uid));
          if (snap.exists()) {
            const v = snap.data();
            Account.data = deepMerge(defaultData(), JSON.parse(v.data || '{}'));
            if (v.name) Account.user.name = v.name;
          } else {
            // first Google sign-in: carry over guest progress
            Account.data = deepMerge(defaultData(), guestData || {});
            await Account.saveNow();
          }
        } catch (e) { console.warn('cloud load failed', e); }
        Account.emit();
      } else if (!Account.user || Account.user.provider === 'google') {
        ensureGuest();
      }
      if (first) { first = false; resolve(); }
    });
  });
}

Account.ready = (async () => {
  ensureGuest();
  if (CLOUD) {
    try { await initFirebase(); } catch (e) { console.warn('Firebase init failed, staying local', e); }
  }
  Account.emit();
  return Account;
})();

window.addEventListener('beforeunload', () => { if (saveTimer) Account.saveNow(); });

// ---------- leaderboards (racing records etc.) ----------
export async function submitRecord(board, ms) {
  if (!Account.user) return;
  const name = Account.user.name;
  if (Account.user.provider === 'google' && fb) {
    const { doc, getDoc, setDoc } = fb.fs;
    const ref = doc(fb.db, 'records', board, 'times', Account.user.uid);
    try {
      const old = await getDoc(ref);
      if (!old.exists() || old.data().ms > ms) await setDoc(ref, { name, ms, at: Date.now() });
    } catch (e) { console.warn(e); }
  }
  const all = readLS(LS_RECORDS, {});
  const list = all[board] || [];
  const mine = list.find(r => r.uid === Account.user.uid);
  if (mine) { if (ms < mine.ms) { mine.ms = ms; mine.name = name; } }
  else list.push({ uid: Account.user.uid, name, ms });
  list.sort((a, b) => a.ms - b.ms);
  all[board] = list.slice(0, 50);
  writeLS(LS_RECORDS, all);
}

export async function topRecords(board, n = 10) {
  if (fb) {
    try {
      const { collection, query, orderBy, limit, getDocs } = fb.fs;
      const q = query(collection(fb.db, 'records', board, 'times'), orderBy('ms'), limit(n));
      const snap = await getDocs(q);
      return snap.docs.map(d => ({ uid: d.id, ...d.data() }));
    } catch (e) { console.warn(e); }
  }
  return (readLS(LS_RECORDS, {})[board] || []).slice(0, n);
}

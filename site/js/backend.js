// The only file that talks to Firebase. online.js sees just the object returned by connect().
const SDK = 'https://www.gstatic.com/firebasejs/11.10.0/';

async function config() {
  try {                                   // Firebase Hosting serves the project's own config here
    const r = await fetch('/__/firebase/init.json');
    if (r.ok) { const c = await r.json(); if (c.apiKey) return c; }
  } catch { /* not on Firebase Hosting */ }
  try { return (await import('./firebase-config.js')).default; } catch { return null; }
}

export async function connect() {
  const cfg = await config();
  if (!cfg?.apiKey) return null;
  const [app, A, F] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(f => import(SDK + f)));
  const fb = app.initializeApp(cfg), auth = A.getAuth(fb), db = F.getFirestore(fb);
  const room = code => F.doc(db, 'rooms', code);
  const me = () => auth.currentUser.uid;

  return {
    onUser: cb => A.onAuthStateChanged(auth, u => cb(u && { uid: u.uid, email: u.email, name: u.displayName || u.email.split('@')[0] })),
    async signUp(email, password, name) {
      const { user } = await A.createUserWithEmailAndPassword(auth, email, password);
      await A.updateProfile(user, { displayName: name });
    },
    signIn: (email, password) => A.signInWithEmailAndPassword(auth, email, password),
    signOut: () => A.signOut(auth),
    resetPassword: email => A.sendPasswordResetEmail(auth, email),

    async loadSave() { const s = await F.getDoc(F.doc(db, 'saves', me())); return s.exists() ? JSON.parse(s.data().json) : null; },
    writeSave: data => F.setDoc(F.doc(db, 'saves', me()), { json: JSON.stringify(data), updated: F.serverTimestamp() }),

    createRoom: (code, data) => F.runTransaction(db, async t => { t.set(room(code), { ...data, created: F.serverTimestamp() }); }),
    async getRoom(code) { try { const s = await F.getDoc(room(code)); return s.exists() ? s.data() : null; } catch { return null; } },
    joinRoom: (code, name) => F.runTransaction(db, async t => {
      const s = await t.get(room(code)), d = s.data();
      if (!d || d.status !== 'open' || d.host === me()) throw new Error('That room is not open to join.');
      t.update(room(code), { guest: me(), names: [d.names[0], name], status: 'playing', seen1: Date.now() });
    }),
    async openRooms(mode) {
      const q = F.query(F.collection(db, 'rooms'), F.where('status', '==', 'open'), F.where('public', '==', true), F.where('mode', '==', mode), F.limit(10));
      return (await F.getDocs(q)).docs.map(d => ({ code: d.id, ...d.data() }));
    },
    watchRoom: (code, cb, fail) => F.onSnapshot(room(code), s => s.exists() && cb(s.data()), fail),
    watchMove: (code, seq, cb) => F.onSnapshot(F.doc(db, 'rooms', code, 'moves', String(seq)), s => s.exists() && cb(s.data()), () => {}),
    sendMove: (code, seq, input) => F.setDoc(F.doc(db, 'rooms', code, 'moves', String(seq)), { by: me(), input }),
    updateRoom: (code, patch) => F.updateDoc(room(code), patch),

    record: (name, won) => F.setDoc(F.doc(db, 'users', me()), { name, games: F.increment(1), wins: F.increment(won ? 1 : 0) }, { merge: true }),
    async leaders() { return (await F.getDocs(F.query(F.collection(db, 'users'), F.orderBy('wins', 'desc'), F.limit(20)))).docs.map(d => d.data()); },
  };
}

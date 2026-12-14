import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
import { browserLocalPersistence, getAuth, setPersistence } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyBullSLn4jN1Q26-AatuBmuP_yIv9ugEkc",
  authDomain: "dimad-b463c.firebaseapp.com",
  projectId: "dimad-b463c",
  storageBucket: "dimad-b463c.firebasestorage.app",
  messagingSenderId: "123269277660",
  appId: "1:123269277660:web:2cfa4e826adf1c1e555119",
  measurementId: "G-G04BWQMK7E"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn("Firebase local persistence unavailable", err);
});
const db = getFirestore(app);
const storage = getStorage(app);
let analytics = null;
try {
  analytics = getAnalytics(app);
} catch (err) {
  console.warn("Firebase Analytics unavailable", err);
}

window.DIMAD_FIREBASE = { app, analytics, auth, db, storage };

function cacheDimadIdToken(token) {
  const value = String(token || "").trim();
  if (!value) return;
  try {
    window.__DIMAD_ID_TOKEN = value;
  } catch {
    /* ignore */
  }
  try {
    localStorage.setItem("dimad_fb_token", value);
  } catch {
    /* ignore */
  }
  try {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `dimad_fb_token=${value}; Path=/; SameSite=Lax; Max-Age=3300${secure}`;
  } catch {
    /* ignore */
  }
}

async function publishAuthReady(user) {
  let token = "";
  if (user) {
    try {
      token = (await user.getIdToken(true)) || "";
      cacheDimadIdToken(token);
    } catch {
      try {
        token = (await user.getIdToken(false)) || "";
        cacheDimadIdToken(token);
      } catch {
        token = "";
      }
    }
  } else {
    try {
      delete window.__DIMAD_ID_TOKEN;
    } catch {
      /* ignore */
    }
  }
  try {
    window.dispatchEvent(
      new CustomEvent("dimad:auth-ready", {
        detail: {
          uid: user?.uid || null,
          email: user?.email || null,
          hasToken: Boolean(token)
        }
      })
    );
  } catch {
    /* ignore */
  }
}

auth.authStateReady?.()
  .catch(() => {})
  .finally(() => {
    void publishAuthReady(auth.currentUser);
  });

auth.onAuthStateChanged((user) => {
  void publishAuthReady(user);
});

export { app, analytics, auth, db, storage, cacheDimadIdToken };

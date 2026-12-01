import { auth, db } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  setDoc,
  getDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

function showAlert(message, type = "error") {
  const box = document.getElementById("alertBox");
  if (!box) return;

  const styles = {
    error: "bg-rose-500/15 text-rose-300 border border-rose-500/30",
    success: "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30",
    info: "bg-sky-500/15 text-sky-300 border border-sky-500/30"
  };

  box.className = `mb-4 p-3 rounded-lg text-xs font-medium ${styles[type] || styles.error}`;
  box.textContent = message;
  box.classList.remove("hidden");
}

// Tangani Register di index.html
const registerForm = document.getElementById("registerForm");
if (registerForm) {
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nama = document.getElementById("regName").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const password = document.getElementById("regPassword").value;

    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const user = cred.user;

      await updateProfile(user, { displayName: nama });

      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        nama,
        email,
        poin: 0,
        total_wd: 0,
        status_akun: "aktif",
        created_at: serverTimestamp()
      });

      showAlert("Akun berhasil dibuat! Mengalihkan ke dashboard...", "success");
      setTimeout(() => {
        window.location.href = "dashboard.html";
      }, 800);
    } catch (err) {
      showAlert(`Gagal daftar: ${err.message}`, "error");
    }
  });
}

// Tangani Login di index.html
const loginForm = document.getElementById("loginForm");
if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const userSnap = await getDoc(doc(db, "users", cred.user.uid));

      if (userSnap.exists() && userSnap.data().status_akun === "banned") {
        await signOut(auth);
        showAlert("Akun ini diblokir karena melanggar aturan.", "error");
        return;
      }

      window.location.href = "dashboard.html";
    } catch (err) {
      showAlert(`Gagal masuk: ${err.message}`, "error");
    }
  });
}

// Tangani Logout di halaman mana pun yang punya tombol #btnLogout
const logoutBtn = document.getElementById("btnLogout");
if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    await signOut(auth);
    window.location.href = "index.html";
  });
}

// Helper proteksi halaman privat & ambil data user
export function watchAuthAndUser(onReady) {
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      window.location.href = "index.html";
      return;
    }

    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);
    const userData = snap.exists() ? snap.data() : {
      uid: user.uid,
      nama: user.displayName || "Member",
      email: user.email,
      poin: 0,
      status_akun: "aktif"
    };

    if (userData.status_akun === "banned") {
      await signOut(auth);
      window.location.href = "index.html";
      return;
    }

    onReady(user, userData);
  });
}

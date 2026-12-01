import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  doc,
  onSnapshot,
  updateDoc,
  addDoc,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Masukkan email admin kamu di dalam array ini
const ADMIN_EMAILS = [
  "email_admin_kamu@gmail.com"
];

const POINT_TO_RP = 1;
let allWithdrawals = [];
let allUsers = [];

function formatNumber(num) {
  return (Number(num) || 0).toLocaleString("id-ID");
}

function notifyAdmin(msg, type = "info") {
  if (typeof window.showAdminAlert === "function") {
    window.showAdminAlert(msg, type);
  }
}

function updateStats() {
  const pendingList = allWithdrawals.filter(
    (w) => (w.status || "pending").toLowerCase() === "pending"
  );
  const pendingRp = pendingList.reduce(
    (sum, w) => sum + (Number(w.nominal_rp) || (Number(w.jumlah_poin) || 0) * POINT_TO_RP),
    0
  );

  const pendingEl = document.getElementById("statPendingWd");
  const pendingRpEl = document.getElementById("statPendingRp");
  const totalUsersEl = document.getElementById("statTotalUsers");

  if (pendingEl) pendingEl.textContent = formatNumber(pendingList.length);
  if (pendingRpEl) pendingRpEl.textContent = `Rp ${formatNumber(pendingRp)}`;
  if (totalUsersEl) totalUsersEl.textContent = formatNumber(allUsers.length);
}

function renderWithdrawals() {
  const container = document.getElementById("adminWdList");
  if (!container) return;

  if (!allWithdrawals.length) {
    container.innerHTML =
      '<p class="text-center py-6 text-slate-500">Belum ada permintaan penarikan saldo.</p>';
    return;
  }

  const sorted = [...allWithdrawals].sort((a, b) => {
    const aPending = (a.status || "pending") === "pending" ? 0 : 1;
    const bPending = (b.status || "pending") === "pending" ? 0 : 1;
    if (aPending !== bPending) return aPending - bPending;
    const tA = a.created_at?.toMillis ? a.created_at.toMillis() : 0;
    const tB = b.created_at?.toMillis ? b.created_at.toMillis() : 0;
    return tB - tA;
  });

  container.innerHTML = sorted
    .map((item) => {
      const status = (item.status || "pending").toLowerCase();
      const poin = Number(item.jumlah_poin) || 0;
      const rp = Number(item.nominal_rp) || poin * POINT_TO_RP;
      const isPending = status === "pending";

      let badge =
        '<span class="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-semibold">Pending</span>';
      if (status === "sukses") {
        badge =
          '<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold">Sukses</span>';
      } else if (status === "ditolak") {
        badge =
          '<span class="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 font-semibold">Ditolak</span>';
      }

      return `
        <div class="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="space-y-1">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs font-bold text-white">${item.metode || "-"} • ${item.nomor_tujuan || "-"}</span>
              ${badge}
            </div>
            <p class="text-xs text-slate-300">
              Atas nama: <span class="font-medium text-white">${item.nama_pemilik || "-"}</span>
              • <span class="text-emerald-400 font-semibold">Rp ${formatNumber(rp)}</span> (${formatNumber(poin)} Poin)
            </p>
            <p class="text-[11px] text-slate-500">
              Email: ${item.email || "-"} • UID: <span class="font-mono">${item.uid || "-"}</span>
            </p>
          </div>

          ${
            isPending
              ? `<div class="flex items-center gap-2 shrink-0">
                  <button type="button" onclick="window.approveWd('${item.id}', '${item.uid}', ${poin})"
                    class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition">
                    Setujui
                  </button>
                  <button type="button" onclick="window.rejectWd('${item.id}', '${item.uid}', ${poin})"
                    class="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-xs font-semibold transition">
                    Tolak
                  </button>
                </div>`
              : ""
          }
        </div>
      `;
    })
    .join("");
}

function renderUsers() {
  const container = document.getElementById("adminUserList");
  if (!container) return;

  if (!allUsers.length) {
    container.innerHTML =
      '<p class="text-center py-6 text-slate-500">Belum ada data pengguna.</p>';
    return;
  }

  container.innerHTML = allUsers
    .map((u) => {
      const isBanned = (u.status_akun || "aktif") === "banned";
      const poin = Number(u.poin) || 0;

      return `
        <div class="bg-slate-950/80 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <p class="text-xs font-semibold text-white truncate">${u.nama || "Member"}</p>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                isBanned
                  ? "bg-rose-500/15 text-rose-400"
                  : "bg-emerald-500/15 text-emerald-400"
              }">
                ${isBanned ? "BANNED" : "AKTIF"}
              </span>
            </div>
            <p class="text-[11px] text-slate-500 truncate">
              ${u.email || "-"} • Saldo: <span class="text-emerald-400 font-medium">${formatNumber(poin)} Poin</span>
            </p>
          </div>

          <button type="button" onclick="window.toggleBanUser('${u.id}', ${isBanned})"
            class="px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition ${
              isBanned
                ? "bg-slate-800 hover:bg-slate-700 text-emerald-300"
                : "bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30"
            }">
            ${isBanned ? "Buka Blokir" : "Ban Akun"}
          </button>
        </div>
      `;
    })
    .join("");
}

window.approveWd = async (wdId, uid, poin) => {
  try {
    const userRef = doc(db, "users", uid);
    await runTransaction(db, async (tx) => {
      const wdRef = doc(db, "withdrawals", wdId);
      const userSnap = await tx.get(userRef);
      const currentTotalWd = userSnap.exists() ? Number(userSnap.data().total_wd) || 0 : 0;

      tx.update(wdRef, {
        status: "sukses",
        processed_at: serverTimestamp()
      });

      if (userSnap.exists()) {
        tx.update(userRef, {
          total_wd: currentTotalWd + (Number(poin) || 0)
        });
      }
    });

    notifyAdmin("Penarikan disetujui dan ditandai SUKSES.", "success");
  } catch (err) {
    notifyAdmin(`Gagal menyetujui WD: ${err.message}`, "error");
  }
};

window.rejectWd = async (wdId, uid, poin) => {
  const refundPoin = Number(poin) || 0;
  try {
    const userRef = doc(db, "users", uid);
    const wdRef = doc(db, "withdrawals", wdId);

    await runTransaction(db, async (tx) => {
      const userSnap = await tx.get(userRef);
      if (userSnap.exists()) {
        const latestPoints = Number(userSnap.data().poin) || 0;
        tx.update(userRef, {
          poin: latestPoints + refundPoin
        });
      }

      tx.update(wdRef, {
        status: "ditolak",
        processed_at: serverTimestamp()
      });
    });

    await addDoc(collection(db, "riwayat_poin"), {
      uid,
      sumber_survey: "Refund Withdraw Ditolak",
      jumlah_poin: refundPoin,
      waktu: serverTimestamp()
    });

    notifyAdmin("WD ditolak dan saldo poin berhasil dikembalikan ke user.", "info");
  } catch (err) {
    notifyAdmin(`Gagal menolak WD: ${err.message}`, "error");
  }
};

window.toggleBanUser = async (uid, currentlyBanned) => {
  try {
    const nextStatus = currentlyBanned ? "aktif" : "banned";
    await updateDoc(doc(db, "users", uid), {
      status_akun: nextStatus
    });
    notifyAdmin(
      nextStatus === "banned" ? "Akun berhasil diblokir." : "Blokir akun berhasil dibuka.",
      "info"
    );
  } catch (err) {
    notifyAdmin(`Gagal mengubah status akun: ${err.message}`, "error");
  }
};

const adminLogoutBtn = document.getElementById("btnAdminLogout");
if (adminLogoutBtn) {
  adminLogoutBtn.addEventListener("click", async () => {
    await signOut(auth);
    window.location.href = "index.html";
  });
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.href = "index.html";
    return;
  }

  const emailLower = (user.email || "").toLowerCase();
  const isAllowedAdmin = ADMIN_EMAILS.map((e) => e.toLowerCase()).includes(emailLower);

  if (!isAllowedAdmin) {
    alert("Akses ditolak: akun ini bukan admin.");
    window.location.href = "dashboard.html";
    return;
  }

  onSnapshot(collection(db, "withdrawals"), (snap) => {
    allWithdrawals = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    updateStats();
    renderWithdrawals();
  });

  onSnapshot(collection(db, "users"), (snap) => {
    allUsers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    updateStats();
    renderUsers();
  });
});

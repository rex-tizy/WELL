import { db } from "./firebase-config.js";
import { watchAuthAndUser } from "./auth.js";
import {
  doc,
  onSnapshot,
  collection,
  query,
  where,
  orderBy,
  limit
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const POINT_TO_RP = 1; // Sesuaikan nilai konversi poin ke Rupiah

function formatNumber(num) {
  return (Number(num) || 0).toLocaleString("id-ID");
}

function renderPointHistory(docs) {
  const container = document.getElementById("pointHistory");
  if (!container) return;

  if (!docs.length) {
    container.innerHTML =
      '<p class="text-center py-4 text-slate-500">Belum ada riwayat poin masuk.</p>';
    return;
  }

  container.innerHTML = docs
    .map((item) => {
      const poin = Number(item.jumlah_poin) || 0;
      const isPlus = poin >= 0;
      const sign = isPlus ? "+" : "";
      const colorClass = isPlus ? "text-emerald-400" : "text-rose-400";
      const sumber = item.sumber_survey || "Aktivitas Sistem";
      const waktu = item.waktu?.toDate
        ? item.waktu.toDate().toLocaleString("id-ID", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit"
          })
        : "Baru saja";

      return `
        <div class="flex items-center justify-between bg-slate-950/70 border border-slate-800/80 rounded-xl px-3.5 py-2.5">
          <div>
            <p class="text-xs font-medium text-slate-200">${sumber}</p>
            <p class="text-[11px] text-slate-500 mt-0.5">${waktu}</p>
          </div>
          <span class="text-xs font-bold ${colorClass}">${sign}${formatNumber(poin)} Poin</span>
        </div>
      `;
    })
    .join("");
}

watchAuthAndUser((user, initialUserData) => {
  window.currentUserId = user.uid;

  const nameEl = document.getElementById("userName");
  const pointsEl = document.getElementById("userPoints");
  const valueEl = document.getElementById("pointValue");

  if (nameEl) nameEl.textContent = initialUserData.nama || user.displayName || "Member";

  // Pantau saldo poin user secara real-time
  const userRef = doc(db, "users", user.uid);
  onSnapshot(userRef, (snap) => {
    const data = snap.exists() ? snap.data() : initialUserData;
    const poin = Number(data.poin) || 0;
    const rp = poin * POINT_TO_RP;

    if (nameEl && data.nama) nameEl.textContent = data.nama;
    if (pointsEl) pointsEl.textContent = formatNumber(poin);
    if (valueEl) valueEl.textContent = `Estimasi: Rp ${formatNumber(rp)}`;
  });

  // Pantau riwayat poin user
  const historyQuery = query(
    collection(db, "riwayat_poin"),
    where("uid", "==", user.uid),
    orderBy("waktu", "desc"),
    limit(10)
  );

  onSnapshot(
    historyQuery,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderPointHistory(rows);
    },
    (err) => {
      console.error("Gagal memuat riwayat poin:", err);
    }
  );
});

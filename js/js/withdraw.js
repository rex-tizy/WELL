import { db } from "./firebase-config.js";
import { watchAuthAndUser } from "./auth.js";
import {
  doc,
  onSnapshot,
  collection,
  addDoc,
  query,
  where,
  orderBy,
  limit,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const POINT_TO_RP = 1; // Sesuaikan nilai konversi poin ke Rupiah
const MIN_WITHDRAW_POINTS = 10000; // Minimal penarikan dalam poin

let currentPoints = 0;
let activeUser = null;

function formatNumber(num) {
  return (Number(num) || 0).toLocaleString("id-ID");
}

function showWdAlert(message, type = "error") {
  const box = document.getElementById("wdAlert");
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

function renderStatusBadge(status) {
  const normalized = (status || "pending").toLowerCase();
  if (normalized === "sukses" || normalized === "success" || normalized === "approved") {
    return '<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-semibold">Sukses</span>';
  }
  if (normalized === "ditolak" || normalized === "rejected") {
    return '<span class="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-400 font-semibold">Ditolak</span>';
  }
  return '<span class="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 font-semibold">Pending</span>';
}

function renderWdHistory(docs) {
  const container = document.getElementById("wdHistory");
  if (!container) return;

  if (!docs.length) {
    container.innerHTML =
      '<p class="text-center py-4 text-slate-500">Belum ada riwayat penarikan saldo.</p>';
    return;
  }

  container.innerHTML = docs
    .map((item) => {
      const poin = Number(item.jumlah_poin) || 0;
      const rp = Number(item.nominal_rp) || poin * POINT_TO_RP;
      const metode = item.metode || "E-Wallet";
      const tujuan = item.nomor_tujuan || "-";
      const waktu = item.created_at?.toDate
        ? item.created_at.toDate().toLocaleString("id-ID", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit"
          })
        : "Baru saja";

      return `
        <div class="flex flex-wrap items-center justify-between gap-2 bg-slate-950/70 border border-slate-800/80 rounded-xl px-3.5 py-2.5">
          <div>
            <p class="text-xs font-semibold text-white">${metode} • ${tujuan}</p>
            <p class="text-[11px] text-slate-500 mt-0.5">
              ${formatNumber(poin)} Poin (Rp ${formatNumber(rp)}) • ${waktu}
            </p>
          </div>
          ${renderStatusBadge(item.status)}
        </div>
      `;
    })
    .join("");
}

const withdrawForm = document.getElementById("withdrawForm");
if (withdrawForm) {
  withdrawForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeUser) return;

    const metode = document.getElementById("wdMethod").value;
    const nomorTujuan = document.getElementById("wdAccount").value.trim();
    const namaPemilik = document.getElementById("wdHolderName").value.trim();
    const jumlahPoin = parseInt(document.getElementById("wdPointsInput").value, 10) || 0;

    if (!nomorTujuan || !namaPemilik) {
      showWdAlert("Lengkapi nomor tujuan dan nama pemilik akun.", "error");
      return;
    }

    if (jumlahPoin < MIN_WITHDRAW_POINTS) {
      showWdAlert(
        `Minimal penarikan adalah ${formatNumber(MIN_WITHDRAW_POINTS)} poin.`,
        "error"
      );
      return;
    }

    if (jumlahPoin > currentPoints) {
      showWdAlert("Saldo poin kamu tidak mencukupi untuk penarikan ini.", "error");
      return;
    }

    const nominalRp = jumlahPoin * POINT_TO_RP;
    const userRef = doc(db, "users", activeUser.uid);

    try {
      await runTransaction(db, async (transaction) => {
        const userSnap = await transaction.get(userRef);
        if (!userSnap.exists()) {
          throw new Error("Data akun tidak ditemukan.");
        }

        const latestPoints = Number(userSnap.data().poin) || 0;
        if (latestPoints < jumlahPoin) {
          throw new Error("Saldo poin tidak cukup.");
        }

        transaction.update(userRef, {
          poin: latestPoints - jumlahPoin
        });
      });

      await addDoc(collection(db, "withdrawals"), {
        uid: activeUser.uid,
        email: activeUser.email || "",
        metode,
        nomor_tujuan: nomorTujuan,
        nama_pemilik: namaPemilik,
        jumlah_poin: jumlahPoin,
        nominal_rp: nominalRp,
        status: "pending",
        created_at: serverTimestamp()
      });

      await addDoc(collection(db, "riwayat_poin"), {
        uid: activeUser.uid,
        sumber_survey: `Withdraw ${metode}`,
        jumlah_poin: -jumlahPoin,
        waktu: serverTimestamp()
      });

      withdrawForm.reset();
      if (typeof window.updateWithdrawPreview === "function") {
        window.updateWithdrawPreview();
      }
      showWdAlert(
        `Permintaan WD ${formatNumber(jumlahPoin)} poin (Rp ${formatNumber(nominalRp)}) berhasil dikirim! Menunggu proses admin.`,
        "success"
      );
    } catch (err) {
      showWdAlert(`Gagal mengajukan WD: ${err.message}`, "error");
    }
  });
}

watchAuthAndUser((user, initialUserData) => {
  activeUser = user;

  const availEl = document.getElementById("wdAvailablePoints");
  const estEl = document.getElementById("wdEstimatedRp");

  const userRef = doc(db, "users", user.uid);
  onSnapshot(userRef, (snap) => {
    const data = snap.exists() ? snap.data() : initialUserData;
    currentPoints = Number(data.poin) || 0;
    const rp = currentPoints * POINT_TO_RP;

    if (availEl) availEl.textContent = formatNumber(currentPoints);
    if (estEl) estEl.textContent = `Setara: Rp ${formatNumber(rp)}`;
  });

  const wdQuery = query(
    collection(db, "withdrawals"),
    where("uid", "==", user.uid),
    orderBy("created_at", "desc"),
    limit(15)
  );

  onSnapshot(
    wdQuery,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      renderWdHistory(rows);
    },
    (err) => {
      console.error("Gagal memuat riwayat WD:", err);
    }
  );
});

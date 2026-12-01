import admin from "firebase-admin";

// Inisialisasi Firebase Admin sekali saja (aman untuk serverless Vercel)
if (!admin.apps.length) {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (serviceAccountJson) {
    admin.initializeApp({
      credential: admin.credential.cert(JSON.parse(serviceAccountJson))
    });
  } else {
    admin.initializeApp({
      credential: admin.credential.applicationDefault()
    });
  }
}

const db = admin.firestore();

export default async function handler(req, res) {
  // Penyedia survei biasanya mengirim postback lewat GET atau POST
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ ok: false, message: "Method not allowed" });
  }

  const data = req.method === "POST" ? { ...req.query, ...req.body } : req.query;

  // 1. Cek secret token (opsional tapi disarankan, atur di Environment Variables Vercel)
  const expectedSecret = process.env.POSTBACK_SECRET;
  const receivedSecret = data.secret || data.key || data.token || "";
  if (expectedSecret && receivedSecret !== expectedSecret) {
    return res.status(401).json({ ok: false, message: "Invalid postback secret" });
  }

  // 2. Ambil parameter umum dari penyedia offerwall/survey
  // Sesuaikan nama field dengan dokumentasi partner (misal: uid / user_id / subid, points / reward / payout)
  const uid = String(data.uid || data.user_id || data.subid || "").trim();
  const rawPoints = Number(data.points ?? data.reward ?? data.amount ?? 0);
  const txId = String(data.tx_id || data.trans_id || data.transaction_id || "").trim();
  const partner = String(data.partner || data.source || "Partner Survei").trim();

  if (!uid) {
    return res.status(400).json({ ok: false, message: "Missing user id (uid)" });
  }

  const points = Math.round(rawPoints);
  if (!Number.isFinite(points) || points <= 0) {
    return res.status(400).json({ ok: false, message: "Invalid points amount" });
  }

  const userRef = db.collection("users").doc(uid);
  const historyRef = db.collection("riwayat_poin").doc();

  try {
    await db.runTransaction(async (tx) => {
      // Cegah poin ganda kalau penyedia mengirim ulang tx_id yang sama
      if (txId) {
        const dupSnap = await tx.get(
          db.collection("riwayat_poin").where("tx_id", "==", txId).limit(1)
        );
        if (!dupSnap.empty) {
          return;
        }
      }

      const userSnap = await tx.get(userRef);
      if (!userSnap.exists) {
        throw new Error("User not found");
      }

      const userData = userSnap.data() || {};
      if (userData.status_akun === "banned") {
        throw new Error("User account is banned");
      }

      const currentPoints = Number(userData.poin) || 0;
      tx.update(userRef, {
        poin: currentPoints + points
      });

      const historyPayload = {
        uid,
        sumber_survey: partner,
        jumlah_poin: points,
        waktu: admin.firestore.FieldValue.serverTimestamp()
      };

      if (txId) {
        historyPayload.tx_id = txId;
      }

      tx.set(historyRef, historyPayload);
    });

    // Banyak penyedia survei mengharapkan respons teks "OK" atau status 200
    return res.status(200).send("OK");
  } catch (err) {
    console.error("Postback error:", err);
    return res.status(400).json({ ok: false, message: err.message || "Postback failed" });
  }
}

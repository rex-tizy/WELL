import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD6Bu-zJZP_k3SWiemJaNIBlLjhY3lERBU",
  authDomain: "surveypaywell-8ebae.firebaseapp.com",
  projectId: "surveypaywell-8ebae",
  storageBucket: "surveypaywell-8ebae.firebasestorage.app",
  messagingSenderId: "133461639446",
  appId: "1:133461639446:web:d0c9d59448a0a432f5d037",
  measurementId: "G-ZYFN5QJX7Q"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Import the functions you need from the SDKs you need
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-analytics.js";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyD6Bu-zJZP_k3SWiemJaNIBlLjhY3lERBU",
  authDomain: "surveypaywell-8ebae.firebaseapp.com",
  projectId: "surveypaywell-8ebae",
  storageBucket: "surveypaywell-8ebae.firebasestorage.app",
  messagingSenderId: "133461639446",
  appId: "1:133461639446:web:d0c9d59448a0a432f5d037",
  measurementId: "G-ZYFN5QJX7Q"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

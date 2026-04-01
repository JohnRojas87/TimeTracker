// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCm2i90mmKgI0MNPFqB3VUuRRRfYWBvDsE",
  authDomain: "time-tracker-jr.firebaseapp.com",
  projectId: "time-tracker-jr",
  storageBucket: "time-tracker-jr.firebasestorage.app",
  messagingSenderId: "740206567835",
  appId: "1:740206567835:web:22cd2d680c06b45940413e"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Cloud Firestore and get a reference to the service
export const db = getFirestore(app);

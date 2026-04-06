import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCehoUp_CTc0IdOpRpKYTm7GH3QBaEM1wc",
  authDomain: "brz-sport-horarios.firebaseapp.com",
  projectId: "brz-sport-horarios",
  storageBucket: "brz-sport-horarios.firebasestorage.app",
  messagingSenderId: "900771147410",
  appId: "1:900771147410:web:8c42a39c8ea15884a1c04b",
  measurementId: "G-59C638FYFD"
};

// Inicializamos la aplicación de Firebase
const app = initializeApp(firebaseConfig);

// Inicializamos la Base de Datos en tiempo real
export const db = getFirestore(app);
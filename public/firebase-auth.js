import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyDOTJAAcP79PDuZlLiIpESj5wqKD9FWb1k",
  authDomain: "blitz-ai-6aa17.firebaseapp.com",
  projectId: "blitz-ai-6aa17",
  storageBucket: "blitz-ai-6aa17.firebasestorage.app",
  messagingSenderId: "542576671312",
  appId: "1:542576671312:web:c3dc784eb18bb3d519ef55",
  measurementId: "G-3SG2NF9S00"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

function toProfile(user, fallbackProvider = "firebase") {
  if (!user) return null;
  const providerId = user.providerData?.[0]?.providerId || fallbackProvider;
  const email = user.email || "";
  return {
    uid: user.uid,
    name: user.displayName || (email ? email.split("@")[0] : "User"),
    email,
    photoURL: user.photoURL || "",
    provider: providerId === "google.com" ? "google" : "firebase"
  };
}

function formatAuthError(err) {
  const code = err?.code || "";
  switch (code) {
    case "auth/popup-closed-by-user":
      return "Google sign-in popup was closed.";
    case "auth/cancelled-popup-request":
      return "Sign-in cancelled. Please try again.";
    case "auth/popup-blocked":
      return "Popup was blocked by your browser. Allow popups for this site and try again.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Auth. Add localhost and 127.0.0.1 in Firebase Console -> Authentication -> Settings -> Authorized domains.";
    case "auth/operation-not-allowed":
      return "This sign-in method is not enabled in Firebase Authentication.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Switch to Log in.";
    case "auth/weak-password":
      return "Password must be at least 6 characters.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Incorrect email or password.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your internet connection and try again.";
    default:
      return err?.message || "Authentication failed. Please try again.";
  }
}

window.AnipathiAuth = {
  async signInWithGoogle() {
    const result = await signInWithPopup(auth, googleProvider);
    return toProfile(result.user, "google.com");
  },

  async signUpWithEmail(email, password) {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    return toProfile(result.user, "password");
  },

  async signInWithEmail(email, password) {
    const result = await signInWithEmailAndPassword(auth, email, password);
    return toProfile(result.user, "password");
  },

  async signOut() {
    await signOut(auth);
  },

  onAuthChange(callback) {
    return onAuthStateChanged(auth, (user) => {
      callback(toProfile(user));
    });
  },

  formatAuthError
};

window.dispatchEvent(new CustomEvent("anipathi-auth-ready"));

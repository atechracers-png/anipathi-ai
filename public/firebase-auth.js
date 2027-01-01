import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";

const PENDING_EMAIL_KEY = "anipathi_email_link_pending";

const firebaseConfig = {
  apiKey: "AIzaSyAPGjkeoomCiDNCcqpc-O1dH1kXkiEVLwA",
  authDomain: "anipathi.firebaseapp.com",
  projectId: "anipathi",
  storageBucket: "anipathi.firebasestorage.app",
  messagingSenderId: "430007465492",
  appId: "1:430007465492:web:9b5dd8c3bf91aea60b1901",
  measurementId: "G-2LJ3ZVHYWJ"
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
    case "auth/invalid-action-code":
    case "auth/expired-action-code":
      return "This sign-in link has expired or was already used. Please request a new link.";
    case "auth/missing-email":
      return "Please enter your email address first.";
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

  async signInWithEmailPassword(email, password) {
    const result = await signInWithEmailAndPassword(auth, String(email || "").trim().toLowerCase(), String(password || ""));
    return toProfile(result.user, "password");
  },

  async signUpWithEmailPassword(email, password) {
    const result = await createUserWithEmailAndPassword(auth, String(email || "").trim().toLowerCase(), String(password || ""));
    return toProfile(result.user, "password");
  },

  async sendEmailLink(email) {
    const cleanEmail = String(email || "").trim().toLowerCase();
    const actionCodeSettings = {
      url: window.location.origin + window.location.pathname,
      handleCodeInApp: true
    };
    await sendSignInLinkToEmail(auth, cleanEmail, actionCodeSettings);
    localStorage.setItem(PENDING_EMAIL_KEY, cleanEmail);
    return cleanEmail;
  },

  async completeEmailLinkSignIn() {
    if (!isSignInWithEmailLink(auth, window.location.href)) return null;
    let email = localStorage.getItem(PENDING_EMAIL_KEY) || "";
    if (!email) {
      email = window.prompt("Confirm your email address to finish signing in:") || "";
    }
    email = email.trim().toLowerCase();
    if (!email) return null;
    const result = await signInWithEmailLink(auth, email, window.location.href);
    localStorage.removeItem(PENDING_EMAIL_KEY);
    // Remove one-time Firebase sign-in query params from the address bar cleanly
    window.history.replaceState({}, document.title, window.location.pathname);
    return toProfile(result.user, "passwordless");
  },

  async getIdToken() {
    if (!auth.currentUser) return "";
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return "";
    }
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

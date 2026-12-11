// Bundled into vendor/firebase.js with: npx esbuild tools/firebase-entry.js --bundle --format=esm --minify --outfile=vendor/firebase.js
export { initializeApp } from 'firebase/app';
export {
  getAuth, signInAnonymously, onAuthStateChanged, GoogleAuthProvider,
  signInWithPopup, signInWithCredential, signOut, connectAuthEmulator
} from 'firebase/auth';
export {
  getFirestore, connectFirestoreEmulator, doc, collection, query, orderBy, limit,
  getDoc, getDocs, onSnapshot, writeBatch, serverTimestamp, updateDoc, deleteDoc, setDoc
} from 'firebase/firestore';

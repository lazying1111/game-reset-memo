import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInAnonymously, signInWithPopup, signOut,
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import {
  collection, deleteDoc, doc, getFirestore, onSnapshot, setDoc,
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

function memoStore(app, user) {
  const memos = collection(getFirestore(app), "users", user.uid, "memos");

  return {
    listen(onChange, onError) {
      return onSnapshot(memos, { includeMetadataChanges: true }, (snapshot) => {
        onChange(
          snapshot.docs.map((entry) => ({ ...entry.data(), id: entry.id })),
          snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites,
        );
      }, onError);
    },
    save(id, memo) {
      return setDoc(doc(memos, id), memo);
    },
    remove(id) {
      return deleteDoc(doc(memos, id));
    },
  };
}

export async function connectFirebase(config) {
  const guestApp = initializeApp(config);
  const googleApp = initializeApp(config, "google-account");
  const guestAuth = getAuth(guestApp);
  const googleAuth = getAuth(googleApp);
  await Promise.all([guestAuth.authStateReady(), googleAuth.authStateReady()]);

  return {
    watchGoogle: (onChange) => onAuthStateChanged(googleAuth, (user) => {
      onChange(user, user ? memoStore(googleApp, user) : null);
    }),
    signIn() {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      return signInWithPopup(googleAuth, provider);
    },
    signOut: () => signOut(googleAuth),
    async openGuest() {
      const user = guestAuth.currentUser ?? (await signInAnonymously(guestAuth)).user;
      return memoStore(guestApp, user);
    },
  };
}

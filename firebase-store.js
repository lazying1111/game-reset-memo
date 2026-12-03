import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js";
import {
  collection, deleteDoc, doc, getFirestore, onSnapshot, setDoc,
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

export async function connectFirebase(config) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  await auth.authStateReady();
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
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

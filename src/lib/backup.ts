import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";

export interface BackupPayloadV1 {
  exportedAt: string;
  schemaVersion: 1;
  projectId: string;
  uid: string;
  email: string;
  profile: Record<string, unknown> | null;
  habits: Array<Record<string, unknown> & { id: string }>;
  logs: Array<Record<string, unknown> & { id: string }>;
  tasks: Array<Record<string, unknown> & { id: string }>;
}

/**
 * Strictly read-only export of all Firestore collections for the current user.
 * Performs only getDoc/getDocs reads and never mutates database state.
 */
export async function exportUserDataReadOnly(
  uid: string,
  email: string
): Promise<BackupPayloadV1> {
  const [profileSnap, habitsSnap, logsSnap, tasksSnap] = await Promise.all([
    getDoc(doc(db, "users", uid)),
    getDocs(collection(db, "users", uid, "habits")),
    getDocs(collection(db, "users", uid, "logs")),
    getDocs(collection(db, "users", uid, "tasks")),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    projectId: db.app.options.projectId || "alan-personal-tracker",
    uid,
    email,
    profile: profileSnap.exists()
      ? (profileSnap.data() as Record<string, unknown>)
      : null,
    habits: habitsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Record<string, unknown>),
    })),
    logs: logsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Record<string, unknown>),
    })),
    tasks: tasksSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Record<string, unknown>),
    })),
  };
}

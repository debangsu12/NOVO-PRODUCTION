import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth, db } from './firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testWorkspaceFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

export async function connectFirebaseWorkspace() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export interface DailyTaskItem {
  id: string;
  employeeId: string;
  employeeCode: string;
  userId: string;
  taskDate: string;
  title: string;
  notes?: string;
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeLimited(value: string, maxLen: number): string {
  return String(value || '').trim().slice(0, maxLen);
}

export function subscribeDailyTasks(params: {
  userId: string;
  employeeId: string;
  taskDate: string;
  onData: (tasks: DailyTaskItem[]) => void;
  onError: (err: Error) => void;
}): Unsubscribe {
  const { userId, employeeId, taskDate, onData, onError } = params;
  const path = 'daily_tasks';

  const q = query(
    collection(db, path),
    where('userId', '==', userId),
    where('taskDate', '==', taskDate)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: DailyTaskItem[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DailyTaskItem, 'id'>),
        }))
        .filter((item) => item.employeeId === employeeId);

      items.sort((a, b) => {
        const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return aSec - bSec;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error('Failed to load daily tasks'));
      }
    }
  );
}

export async function createDailyTask(params: {
  employeeId: string;
  employeeCode: string;
  taskDate: string;
  title: string;
  notes?: string;
}): Promise<string> {
  const path = 'daily_tasks';
  const currentUser = auth.currentUser;
  if (!currentUser?.uid) {
    throw new Error('Connect Firebase authentication first to save daily tasks in Firestore.');
  }

  const safeEmployeeId = sanitizeLimited(params.employeeId, 128);
  const safeEmployeeCode = sanitizeLimited(params.employeeCode, 40);
  const safeDate = sanitizeLimited(params.taskDate, 10);
  const safeTitle = sanitizeLimited(params.title, 160);
  const safeNotes = sanitizeLimited(params.notes || '', 500);

  if (!VALID_ID_REGEX.test(safeEmployeeId)) {
    throw new Error('Invalid employee identifier format.');
  }
  if (!DATE_REGEX.test(safeDate)) {
    throw new Error('Invalid task date format.');
  }
  if (!safeTitle) {
    throw new Error('Task title cannot be empty.');
  }

  const payload: Record<string, unknown> = {
    employeeId: safeEmployeeId,
    employeeCode: safeEmployeeCode,
    userId: currentUser.uid,
    taskDate: safeDate,
    title: safeTitle,
    completed: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (safeNotes) {
    payload.notes = safeNotes;
  }

  try {
    const ref = await addDoc(collection(db, path), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDailyTask(
  taskId: string,
  updates: { title?: string; notes?: string; completed?: boolean }
): Promise<void> {
  const path = `daily_tasks/${taskId}`;
  const currentUser = auth.currentUser;
  if (!currentUser?.uid) {
    throw new Error('Connect Firebase authentication first to update daily tasks.');
  }
  if (!VALID_ID_REGEX.test(taskId)) {
    throw new Error('Invalid task document ID.');
  }

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.title !== undefined) {
    const safeTitle = sanitizeLimited(updates.title, 160);
    if (!safeTitle) {
      throw new Error('Task title cannot be empty.');
    }
    payload.title = safeTitle;
  }
  if (updates.notes !== undefined) {
    payload.notes = sanitizeLimited(updates.notes, 500);
  }
  if (updates.completed !== undefined) {
    payload.completed = Boolean(updates.completed);
  }

  try {
    await updateDoc(doc(db, 'daily_tasks', taskId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDailyTask(taskId: string): Promise<void> {
  const path = `daily_tasks/${taskId}`;
  const currentUser = auth.currentUser;
  if (!currentUser?.uid) {
    throw new Error('Connect Firebase authentication first to delete daily tasks.');
  }
  if (!VALID_ID_REGEX.test(taskId)) {
    throw new Error('Invalid task document ID.');
  }

  try {
    await deleteDoc(doc(db, 'daily_tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncAttendanceToFirestore(params: {
  employeeId: string;
  employeeCode: string;
  attendanceDate: string;
  status: 'present' | 'checked_out' | 'extended';
  checkInAt?: string;
  checkOutAt?: string;
  elapsedSeconds: number;
  notes?: string;
}): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser?.uid || !currentUser.emailVerified) {
    return false;
  }

  const safeEmployeeId = sanitizeLimited(params.employeeId, 128);
  const safeEmployeeCode = sanitizeLimited(params.employeeCode, 40);
  const safeDate = sanitizeLimited(params.attendanceDate, 10);

  if (!VALID_ID_REGEX.test(safeEmployeeId) || !DATE_REGEX.test(safeDate)) {
    return false;
  }

  const recordId = `${safeEmployeeId}_${safeDate}`.slice(0, 128);
  const path = `employee_attendance/${recordId}`;
  const docRef = doc(db, 'employee_attendance', recordId);
  const clampedSeconds = Math.max(0, Math.min(86400, Math.floor(params.elapsedSeconds || 0)));
  const safeNotes = sanitizeLimited(params.notes || '', 2000);
  const safeCheckIn = sanitizeLimited(params.checkInAt || '', 64);
  const safeCheckOut = sanitizeLimited(params.checkOutAt || '', 64);

  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      await setDoc(docRef, {
        userId: currentUser.uid,
        employeeId: safeEmployeeId,
        employeeCode: safeEmployeeCode,
        attendanceDate: safeDate,
        status: params.status,
        checkInAt: safeCheckIn,
        checkOutAt: safeCheckOut,
        elapsedSeconds: clampedSeconds,
        notes: safeNotes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(docRef, {
        status: params.status,
        checkInAt: safeCheckIn,
        checkOutAt: safeCheckOut,
        elapsedSeconds: clampedSeconds,
        notes: safeNotes,
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

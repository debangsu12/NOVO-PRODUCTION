import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { 
  User, 
  onAuthStateChanged, 
  signInWithPopup, 
  signOut as firebaseSignOut 
} from 'firebase/auth';
import { 
  doc, 
  setDoc, 
  serverTimestamp, 
  collection, 
  query, 
  where, 
  orderBy, 
  onSnapshot 
} from 'firebase/firestore';
import { auth, db, googleAuthProvider } from '../lib/firebase';
import { FirestoreProjectItem, sanitizeInput } from '../lib/googleServices';
import { sanitizeUserFacingErrorMessage } from '../lib/security';

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  createdAt?: unknown;
  lastLoginAt?: unknown;
}

interface AuthContextType {
  user: User | null;
  userProfile: UserProfileData | null;
  inquiries: FirestoreProjectItem[];
  inquiryCount: number;
  loading: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const [inquiries, setInquiries] = useState<FirestoreProjectItem[]>([]);
  const [loading, setLoading] = useState(true);

  const isAdmin = Boolean(
    user && (user.email === 't74270967@gmail.com' || user.email === 'debangsu@novoproduction.com')
  );

  // Sync user profile with Firestore /users/{userId}
  const syncUserProfile = async (currentUser: User) => {
    try {
      const userRef = doc(db, 'users', currentUser.uid);
      const cleanProfile: UserProfileData = {
        uid: currentUser.uid,
        displayName: sanitizeInput(currentUser.displayName, 100) || 'Verified Creator',
        email: sanitizeInput(currentUser.email, 100),
        photoURL: sanitizeInput(currentUser.photoURL, 500) || '',
      };

      await setDoc(
        userRef,
        {
          ...cleanProfile,
          lastLoginAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        },
        { merge: true }
      );

      setUserProfile(cleanProfile);
    } catch (err) {
      console.warn('Could not sync user profile:', sanitizeUserFacingErrorMessage(err));
    }
  };

  // Auth State Listener & Inquiries Real-time listener
  useEffect(() => {
    let unsubscribeInquiries: (() => void) | undefined;

    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (currentUser) {
        // Persist/update user profile in Firestore
        await syncUserProfile(currentUser);

        // Real-time Firestore sync of project inquiries belonging to this user
        try {
          const inquiriesQuery = query(
            collection(db, 'project_inquiries'),
            where('userId', '==', currentUser.uid),
            orderBy('createdAt', 'desc')
          );

          unsubscribeInquiries = onSnapshot(
            inquiriesQuery,
            (snapshot) => {
              const items: FirestoreProjectItem[] = snapshot.docs.map((docSnap) => ({
                id: docSnap.id,
                ...(docSnap.data() as FirestoreProjectItem),
              }));
              setInquiries(items);
            },
            (error) => {
              console.warn('Inquiries listener notice:', sanitizeUserFacingErrorMessage(error));
            }
          );
        } catch (queryErr) {
          console.warn('Inquiries query notice:', sanitizeUserFacingErrorMessage(queryErr));
        }
      } else {
        setUserProfile(null);
        setInquiries([]);
        if (unsubscribeInquiries) {
          unsubscribeInquiries();
          unsubscribeInquiries = undefined;
        }
      }

      setLoading(false);
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeInquiries) unsubscribeInquiries();
    };
  }, []);

  const signInWithGoogle = async (): Promise<User | null> => {
    try {
      setLoading(true);
      const result = await signInWithPopup(auth, googleAuthProvider);
      await syncUserProfile(result.user);
      return result.user;
    } catch (error) {
      const sanitized = sanitizeUserFacingErrorMessage(error, 'Authentication could not be completed.');
      console.warn('Sign-in status:', sanitized);
      throw new Error(sanitized);
    } finally {
      setLoading(false);
    }
  };

  const signOutUser = async (): Promise<void> => {
    try {
      setLoading(true);
      await firebaseSignOut(auth);
      setUser(null);
      setUserProfile(null);
      setInquiries([]);
    } catch (error) {
      const sanitized = sanitizeUserFacingErrorMessage(error, 'Sign-out failed.');
      console.warn('Sign-out status:', sanitized);
      throw new Error(sanitized);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        inquiries,
        inquiryCount: inquiries.length,
        loading,
        isAdmin,
        signInWithGoogle,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

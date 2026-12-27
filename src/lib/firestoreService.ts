import type { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  GIFT_CATALOG,
  GENERATED_STREAM_COVERS,
  calculateCreatorEarningsCents,
  isAdultAge,
  type CoinPack,
  type QualityPreset,
  type StreamCategory,
  type SupportedLocale,
  type UserGender,
  type ViewingInterest,
} from '../shared/catalog.ts';
import { OperationType, db, handleFirestoreError } from './firebase.ts';

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  country: string;
  language: SupportedLocale | 'fr' | 'ja';
  role: 'viewer' | 'creator' | 'moderator' | 'admin';
  gender?: UserGender;
  interestedIn?: ViewingInterest;
  ageVerified18Plus?: boolean;
  onboardingCompleted?: boolean;
  isVerified: boolean;
  status: 'active' | 'suspended';
  followersCount: number;
  followingCount: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivateAccount {
  uid: string;
  email: string;
  birthDate?: string;
  ageVerified18Plus?: boolean;
  coinBalance: number;
  creatorEarningsCents: number;
}

export interface LiveRoom {
  id: string;
  hostId: string;
  hostName: string;
  hostAvatar: string;
  title: string;
  category: StreamCategory;
  country: string;
  language: SupportedLocale | 'fr' | 'ja';
  visibility: 'public' | 'private';
  status: 'live' | 'ended' | 'suspended';
  viewerCount: number;
  likesCount: number;
  coverUrl: string;
  allowGuests: boolean;
  qualityPreset: QualityPreset;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface RoomMessageRecord {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  body: string;
  type: 'chat' | 'gift' | 'system';
  giftSlug: string;
  giftCoins: number;
  createdAt?: Timestamp;
}

export interface RoomGuestRecord {
  id: string;
  roomId: string;
  userId: string;
  displayName: string;
  status: 'invited' | 'on_stage' | 'removed';
  micEnabled: boolean;
  camEnabled: boolean;
}

export interface WalletTransactionRecord {
  id: string;
  userId: string;
  counterpartyId: string;
  roomId: string;
  type: 'purchase' | 'gift_sent' | 'gift_received' | 'payout_request';
  amountCoins: number;
  amountCents: number;
  idempotencyKey: string;
  giftSlug: string;
  status: 'completed' | 'pending' | 'flagged';
  createdAt?: Timestamp;
}

export interface ReportRecord {
  id: string;
  reporterId: string;
  targetUserId: string;
  roomId: string;
  reason: 'harassment' | 'spam' | 'inappropriate_content' | 'fraud';
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  reviewedBy: string;
  createdAt?: Timestamp;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  type: 'follow' | 'gift' | 'live_start' | 'moderation';
  title: string;
  body: string;
  read: boolean;
  createdAt?: Timestamp;
}

export interface DirectMessageRecord {
  id: string;
  senderId: string;
  receiverId: string;
  body: string;
  createdAt?: Timestamp;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt?: Timestamp;
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'a.arquiteto.a@gmail.com';

function sanitizeUsername(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 24);
  return cleaned.length >= 2 ? cleaned : `creator_${Date.now().toString(36).slice(-5)}`;
}

export async function ensureUserAccount(firebaseUser: User, preferredLocale: SupportedLocale = 'pt'): Promise<{
  profile: UserProfile;
  privateAccount: UserPrivateAccount;
  isAdmin: boolean;
}> {
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'account');

  let profile: UserProfile;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const isBootstrapAdmin =
        firebaseUser.email === BOOTSTRAPPED_ADMIN_EMAIL && firebaseUser.emailVerified;
      const baseName =
        firebaseUser.displayName?.trim().slice(0, 60) ||
        firebaseUser.email?.split('@')[0] ||
        'Criador Global';
      const newProfile: Record<string, unknown> = {
        uid,
        username: sanitizeUsername(firebaseUser.email?.split('@')[0] || uid.slice(0, 8)),
        displayName: baseName,
        bio: 'Transmitindo ao vivo no Orbis Live.',
        avatarUrl: (firebaseUser.photoURL || GENERATED_STREAM_COVERS.podcast).slice(0, 500),
        country: 'BR',
        language: preferredLocale,
        role: isBootstrapAdmin ? 'admin' : 'creator',
        gender: 'other',
        interestedIn: 'both',
        ageVerified18Plus: false,
        onboardingCompleted: false,
        isVerified: isBootstrapAdmin,
        status: 'active',
        followersCount: 0,
        followingCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, newProfile);
      profile = {
        ...(newProfile as unknown as UserProfile),
      };
    } else {
      profile = snap.data() as UserProfile;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  let privateAccount: UserPrivateAccount;
  try {
    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      const privPayload = {
        uid,
        email: (firebaseUser.email || '').slice(0, 254),
        birthDate: '',
        ageVerified18Plus: false,
        coinBalance: 0,
        creatorEarningsCents: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(privateRef, privPayload);
      privateAccount = {
        uid,
        email: privPayload.email,
        birthDate: '',
        ageVerified18Plus: false,
        coinBalance: 0,
        creatorEarningsCents: 0,
      };
    } else {
      const data = privSnap.data();
      privateAccount = {
        uid,
        email: String(data.email || ''),
        birthDate: typeof data.birthDate === 'string' ? data.birthDate : '',
        ageVerified18Plus: Boolean(data.ageVerified18Plus),
        coinBalance: Number(data.coinBalance || 0),
        creatorEarningsCents: Number(data.creatorEarningsCents || 0),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/private/account`);
  }

  const isAdmin =
    profile.role === 'admin' ||
    profile.role === 'moderator' ||
    (firebaseUser.email === BOOTSTRAPPED_ADMIN_EMAIL && firebaseUser.emailVerified);

  return { profile, privateAccount, isAdmin };
}

export async function completeUserOnboarding(
  uid: string,
  input: {
    displayName: string;
    country: string;
    language: SupportedLocale;
    gender: UserGender;
    interestedIn: ViewingInterest;
    birthDate: string;
    confirmed18Plus: boolean;
  },
): Promise<{
  gender: UserGender;
  interestedIn: ViewingInterest;
  country: string;
  language: SupportedLocale;
  displayName: string;
  ageVerified18Plus: true;
  onboardingCompleted: true;
}> {
  if (!input.confirmed18Plus) {
    throw new Error('Confirmação de maioridade (18+) obrigatória para todos os países.');
  }
  if (!isAdultAge(input.birthDate)) {
    throw new Error('Cadastro bloqueado: permitido somente para maiores de 18 anos em todos os países.');
  }

  const cleanDisplayName = input.displayName.trim().slice(0, 60) || 'Usuário Orbis';
  const cleanCountry = input.country.trim().slice(0, 4) || 'BR';
  const cleanBirthDate = input.birthDate.trim();

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      displayName: cleanDisplayName,
      country: cleanCountry,
      language: input.language,
      gender: input.gender,
      interestedIn: input.interestedIn,
      ageVerified18Plus: true,
      onboardingCompleted: true,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid, 'private', 'account'), {
      birthDate: cleanBirthDate,
      ageVerified18Plus: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      displayName: cleanDisplayName,
      country: cleanCountry,
      language: input.language,
      gender: input.gender,
      interestedIn: input.interestedIn,
      ageVerified18Plus: true,
      onboardingCompleted: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/onboarding`);
  }
}

export async function updateUserProfile(
  uid: string,
  patch: Pick<UserProfile, 'username' | 'displayName' | 'bio' | 'avatarUrl' | 'country' | 'language' | 'role'> & {
    gender?: UserGender;
    interestedIn?: ViewingInterest;
  },
): Promise<void> {
  try {
    const allowedRole = patch.role === 'viewer' ? 'viewer' : 'creator';
    const payload: Record<string, unknown> = {
      username: sanitizeUsername(patch.username),
      displayName: patch.displayName.trim().slice(0, 60) || 'Criador',
      bio: patch.bio.trim().slice(0, 240),
      avatarUrl: patch.avatarUrl.trim().slice(0, 500),
      country: patch.country.trim().slice(0, 4) || 'BR',
      language: patch.language,
      role: allowedRole,
      updatedAt: serverTimestamp(),
    };
    if (patch.gender) payload.gender = patch.gender;
    if (patch.interestedIn) payload.interestedIn = patch.interestedIn;
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchPublicCreators(maxCount = 30): Promise<UserProfile[]> {
  try {
    const q = query(
      collection(db, 'users'),
      where('status', '==', 'active'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }
}

export async function fetchPublicRooms(maxCount = 40): Promise<LiveRoom[]> {
  try {
    const q = query(
      collection(db, 'rooms'),
      where('visibility', '==', 'public'),
      limit(maxCount),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LiveRoom, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'rooms');
  }
}

export function subscribePublicRooms(
  onUpdate: (rooms: LiveRoom[]) => void,
  maxCount = 40,
): Unsubscribe {
  const q = query(
    collection(db, 'rooms'),
    where('visibility', '==', 'public'),
    limit(maxCount),
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LiveRoom, 'id'>) })));
    },
    () => {
      // Non-fatal fallback; keep existing rooms
    },
  );
}

export async function fetchMyFollowingIds(uid: string): Promise<string[]> {
  try {
    const q = query(
      collection(db, 'follows'),
      where('followerId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().followingId));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'follows');
  }
}

export async function fetchMyFavoriteRoomIds(uid: string): Promise<string[]> {
  try {
    const q = query(
      collection(db, 'favorites'),
      where('userId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().roomId));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'favorites');
  }
}

export async function fetchMyBlockedIds(uid: string): Promise<string[]> {
  try {
    const q = query(
      collection(db, 'blocks'),
      where('blockerId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data().blockedId));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'blocks');
  }
}

export async function toggleFollowUser(
  currentUid: string,
  targetUid: string,
  currentlyFollowing: boolean,
): Promise<boolean> {
  if (currentUid === targetUid) return currentlyFollowing;
  const followId = `${currentUid}_${targetUid}`;
  const followRef = doc(db, 'follows', followId);
  const currentRef = doc(db, 'users', currentUid);
  const targetRef = doc(db, 'users', targetUid);

  try {
    const batch = writeBatch(db);
    if (currentlyFollowing) {
      batch.delete(followRef);
      batch.update(targetRef, { followersCount: increment(-1), updatedAt: serverTimestamp() });
      batch.update(currentRef, { followingCount: increment(-1), updatedAt: serverTimestamp() });
    } else {
      batch.set(followRef, {
        followerId: currentUid,
        followingId: targetUid,
        createdAt: serverTimestamp(),
      });
      batch.update(targetRef, { followersCount: increment(1), updatedAt: serverTimestamp() });
      batch.update(currentRef, { followingCount: increment(1), updatedAt: serverTimestamp() });

      const notifRef = doc(collection(db, 'notifications'));
      batch.set(notifRef, {
        userId: targetUid,
        type: 'follow',
        title: 'Novo seguidor',
        body: 'Um usuário começou a acompanhar suas transmissões.',
        read: false,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return !currentlyFollowing;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function toggleFavoriteRoom(
  userId: string,
  roomId: string,
  isFavorite: boolean,
): Promise<boolean> {
  const favId = `${userId}_${roomId}`;
  const ref = doc(db, 'favorites', favId);
  try {
    if (isFavorite) {
      await deleteDoc(ref);
      return false;
    }
    await setDoc(ref, {
      userId,
      roomId,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `favorites/${favId}`);
  }
}

export async function toggleBlockUser(
  blockerId: string,
  blockedId: string,
  isBlocked: boolean,
): Promise<boolean> {
  if (blockerId === blockedId) return isBlocked;
  const blockId = `${blockerId}_${blockedId}`;
  const ref = doc(db, 'blocks', blockId);
  try {
    if (isBlocked) {
      await deleteDoc(ref);
      return false;
    }
    await setDoc(ref, {
      blockerId,
      blockedId,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `blocks/${blockId}`);
  }
}

export async function createLiveRoom(
  profile: UserProfile,
  input: {
    title: string;
    category: StreamCategory;
    country: string;
    language: SupportedLocale | 'fr' | 'ja';
    visibility: 'public' | 'private';
    allowGuests: boolean;
    qualityPreset: QualityPreset;
    coverUrl: string;
  },
): Promise<LiveRoom> {
  const roomRef = doc(collection(db, 'rooms'));
  try {
    const payload = {
      hostId: profile.uid,
      hostName: profile.displayName.slice(0, 60),
      hostAvatar: profile.avatarUrl.slice(0, 500),
      title: input.title.trim().slice(0, 120),
      category: input.category,
      country: input.country.slice(0, 4),
      language: input.language,
      visibility: input.visibility,
      status: 'live' as const,
      viewerCount: 1,
      likesCount: 0,
      coverUrl: input.coverUrl.slice(0, 500),
      allowGuests: input.allowGuests,
      qualityPreset: input.qualityPreset,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(roomRef, payload);
    return {
      id: roomRef.id,
      ...payload,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rooms/${roomRef.id}`);
  }
}

export async function updateLiveRoomSettings(
  roomId: string,
  patch: Partial<Pick<LiveRoom, 'qualityPreset' | 'allowGuests' | 'visibility' | 'status' | 'viewerCount' | 'likesCount'>>,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function sendRoomChatMessage(
  roomId: string,
  profile: UserProfile,
  body: string,
  type: 'chat' | 'gift' | 'system' = 'chat',
  giftSlug = '',
  giftCoins = 0,
): Promise<void> {
  const msgRef = doc(collection(db, 'rooms', roomId, 'messages'));
  try {
    await setDoc(msgRef, {
      roomId,
      senderId: profile.uid,
      senderName: profile.displayName.slice(0, 60),
      senderAvatar: profile.avatarUrl.slice(0, 500),
      body: body.trim().slice(0, 500),
      type,
      giftSlug: giftSlug.slice(0, 40),
      giftCoins,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rooms/${roomId}/messages/${msgRef.id}`);
  }
}

export async function fetchRoomMessages(roomId: string): Promise<RoomMessageRecord[]> {
  try {
    const q = query(
      collection(db, 'rooms', roomId, 'messages'),
      where('roomId', '==', roomId),
      orderBy('createdAt', 'asc'),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoomMessageRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `rooms/${roomId}/messages`);
  }
}

export function subscribeRoomMessages(
  roomId: string,
  onUpdate: (messages: RoomMessageRecord[]) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'rooms', roomId, 'messages'),
    where('roomId', '==', roomId),
    orderBy('createdAt', 'asc'),
    limit(60),
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoomMessageRecord, 'id'>) })));
    },
    () => {
      // Non-fatal fallback; WebSocket chat still active
    },
  );
}

export async function upsertRoomGuest(
  roomId: string,
  guestUser: { uid: string; displayName: string },
  state: { status: 'invited' | 'on_stage' | 'removed'; micEnabled: boolean; camEnabled: boolean },
): Promise<void> {
  const ref = doc(db, 'rooms', roomId, 'guests', guestUser.uid);
  try {
    await setDoc(
      ref,
      {
        roomId,
        userId: guestUser.uid,
        displayName: guestUser.displayName.slice(0, 60),
        status: state.status,
        micEnabled: state.micEnabled,
        camEnabled: state.camEnabled,
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rooms/${roomId}/guests/${guestUser.uid}`);
  }
}

export async function purchaseCoinPack(
  uid: string,
  pack: CoinPack,
  idempotencyKey: string,
): Promise<number> {
  const txId = `tx_${idempotencyKey}`;
  const txRef = doc(db, 'wallet_transactions', txId);
  const privRef = doc(db, 'users', uid, 'private', 'account');

  try {
    const existing = await getDoc(txRef);
    if (existing.exists()) {
      return 0; // Idempotent guard
    }
    const totalCoins = pack.coins + pack.bonusCoins;
    const batch = writeBatch(db);
    batch.set(txRef, {
      userId: uid,
      counterpartyId: 'platform',
      roomId: 'wallet',
      type: 'purchase',
      amountCoins: totalCoins,
      amountCents: pack.priceUsdCents,
      idempotencyKey,
      giftSlug: pack.id,
      status: 'completed',
      createdAt: serverTimestamp(),
    });
    batch.update(privRef, {
      coinBalance: increment(totalCoins),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return totalCoins;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wallet_transactions/${txId}`);
  }
}

export async function sendVirtualGift(
  sender: UserProfile,
  senderBalance: number,
  room: LiveRoom,
  giftSlug: string,
  idempotencyKey: string,
): Promise<{ spentCoins: number; creatorCents: number }> {
  const gift = GIFT_CATALOG.find((g) => g.slug === giftSlug);
  if (!gift) {
    throw new Error('Presente inválido.');
  }
  if (senderBalance < gift.coinCost) {
    throw new Error('Saldo insuficiente de moedas.');
  }

  const txId = `gift_${idempotencyKey}`;
  const txRef = doc(db, 'wallet_transactions', txId);
  const senderPrivRef = doc(db, 'users', sender.uid, 'private', 'account');
  const hostPrivRef = doc(db, 'users', room.hostId, 'private', 'account');
  const msgRef = doc(collection(db, 'rooms', room.id, 'messages'));
  const notifRef = doc(collection(db, 'notifications'));
  const creatorCents = calculateCreatorEarningsCents(gift.coinCost);

  try {
    const existing = await getDoc(txRef);
    if (existing.exists()) {
      return { spentCoins: 0, creatorCents: 0 };
    }

    const batch = writeBatch(db);
    batch.set(txRef, {
      userId: sender.uid,
      counterpartyId: room.hostId,
      roomId: room.id,
      type: 'gift_sent',
      amountCoins: gift.coinCost,
      amountCents: creatorCents,
      idempotencyKey,
      giftSlug: gift.slug,
      status: 'completed',
      createdAt: serverTimestamp(),
    });
    batch.update(senderPrivRef, {
      coinBalance: increment(-gift.coinCost),
      updatedAt: serverTimestamp(),
    });

    if (room.hostId !== sender.uid) {
      const hostPrivSnap = await getDoc(hostPrivRef);
      if (hostPrivSnap.exists()) {
        batch.update(hostPrivRef, {
          coinBalance: increment(gift.coinCost),
          creatorEarningsCents: increment(creatorCents),
          updatedAt: serverTimestamp(),
        });
      }
    }

    batch.set(msgRef, {
      roomId: room.id,
      senderId: sender.uid,
      senderName: sender.displayName.slice(0, 60),
      senderAvatar: sender.avatarUrl.slice(0, 500),
      body: `Enviou ${gift.name.pt} (${gift.coinCost} moedas)`,
      type: 'gift',
      giftSlug: gift.slug,
      giftCoins: gift.coinCost,
      createdAt: serverTimestamp(),
    });

    batch.set(notifRef, {
      userId: room.hostId,
      type: 'gift',
      title: 'Presente recebido',
      body: `${sender.displayName} enviou ${gift.name.pt} na sua live.`,
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { spentCoins: gift.coinCost, creatorCents };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `wallet_transactions/${txId}`);
  }
}

export async function fetchWalletTransactions(uid: string): Promise<WalletTransactionRecord[]> {
  try {
    const q = query(
      collection(db, 'wallet_transactions'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransactionRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'wallet_transactions');
  }
}

export async function fetchMyNotifications(uid: string): Promise<NotificationRecord[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationRecord, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
  }
}

export async function sendDirectMessage(
  senderId: string,
  receiverId: string,
  body: string,
): Promise<void> {
  const ref = doc(collection(db, 'direct_messages'));
  try {
    await setDoc(ref, {
      senderId,
      receiverId,
      body: body.trim().slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `direct_messages/${ref.id}`);
  }
}

export async function fetchDirectMessages(uid: string): Promise<DirectMessageRecord[]> {
  try {
    const sentQ = query(collection(db, 'direct_messages'), where('senderId', '==', uid), limit(40));
    const recvQ = query(collection(db, 'direct_messages'), where('receiverId', '==', uid), limit(40));
    const [sentSnap, recvSnap] = await Promise.all([getDocs(sentQ), getDocs(recvQ)]);
    const map = new Map<string, DirectMessageRecord>();
    for (const d of [...sentSnap.docs, ...recvSnap.docs]) {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<DirectMessageRecord, 'id'>) });
    }
    return Array.from(map.values()).sort(
      (a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'direct_messages');
  }
}

export async function submitModerationReport(
  reporterId: string,
  targetUserId: string,
  roomId: string,
  reason: 'harassment' | 'spam' | 'inappropriate_content' | 'fraud',
  details: string,
): Promise<void> {
  const ref = doc(collection(db, 'reports'));
  try {
    await setDoc(ref, {
      reporterId,
      targetUserId,
      roomId,
      reason,
      details: details.trim().slice(0, 500),
      status: 'open',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${ref.id}`);
  }
}

// --- Admin Operations ---

export async function fetchAdminDashboardData(): Promise<{
  users: UserProfile[];
  rooms: LiveRoom[];
  reports: ReportRecord[];
  transactions: WalletTransactionRecord[];
  auditLogs: AuditLogRecord[];
}> {
  try {
    const [uSnap, rSnap, repSnap, txSnap, logSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(60))),
      getDocs(query(collection(db, 'rooms'), limit(60))),
      getDocs(query(collection(db, 'reports'), limit(60))),
      getDocs(query(collection(db, 'wallet_transactions'), limit(60))),
      getDocs(query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(60))),
    ]);
    return {
      users: uSnap.docs.map((d) => d.data() as UserProfile),
      rooms: rSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LiveRoom, 'id'>) })),
      reports: repSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportRecord, 'id'>) })),
      transactions: txSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletTransactionRecord, 'id'>) })),
      auditLogs: logSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogRecord, 'id'>) })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_dashboard');
  }
}

export async function adminUpdateRoomStatus(
  actor: { uid: string; email: string },
  roomId: string,
  status: 'live' | 'ended' | 'suspended',
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', roomId), { status, updatedAt: serverTimestamp() });
    batch.set(doc(collection(db, 'audit_logs')), {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: `room_status_${status}`,
      entityType: 'room',
      entityId: roomId,
      details: `Moderador alterou o status da sala para ${status}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function adminUpdateUserAccount(
  actor: { uid: string; email: string },
  targetUid: string,
  patch: { role: UserProfile['role']; status: UserProfile['status']; isVerified: boolean },
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUid), {
      role: patch.role,
      status: patch.status,
      isVerified: patch.isVerified,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'audit_logs')), {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: 'user_moderation_update',
      entityType: 'user',
      entityId: targetUid,
      details: `Role=${patch.role}, Status=${patch.status}, Verified=${patch.isVerified}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminResolveReport(
  actor: { uid: string; email: string },
  reportId: string,
  status: 'reviewing' | 'resolved' | 'dismissed',
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'reports', reportId), {
      status,
      reviewedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'audit_logs')), {
      actorId: actor.uid,
      actorEmail: actor.email,
      action: `report_${status}`,
      entityType: 'report',
      entityId: reportId,
      details: `Denúncia marcada como ${status}.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function seedOfficialCatalog(adminUser: UserProfile, adminEmail: string): Promise<number> {
  const creators = [
    {
      uid: 'creator_sophia_br',
      username: 'sophia_podcast',
      displayName: 'Sophia Ribeiro',
      bio: 'Host do Estúdio Global · Tecnologia, música e conversas ao vivo.',
      avatarUrl: GENERATED_STREAM_COVERS.podcast,
      country: 'BR',
      language: 'pt' as const,
      gender: 'female' as const,
      followersCount: 4520,
      roomId: 'room_official_podcast_br',
      roomTitle: 'Podcast Global: Futuro do Streaming & WebRTC',
      category: 'talk' as const,
      viewerCount: 1240,
      likesCount: 3820,
      coverUrl: GENERATED_STREAM_COVERS.podcast,
    },
    {
      uid: 'creator_lena_es',
      username: 'lena_synth',
      displayName: 'Lena Vane',
      bio: 'Live analog synthesizer sets from Madrid & Berlin.',
      avatarUrl: GENERATED_STREAM_COVERS.music,
      country: 'ES',
      language: 'es' as const,
      gender: 'female' as const,
      followersCount: 8190,
      roomId: 'room_official_music_es',
      roomTitle: 'Sesión Electrónica Analógica en Vivo',
      category: 'music' as const,
      viewerCount: 940,
      likesCount: 2910,
      coverUrl: GENERATED_STREAM_COVERS.music,
    },
    {
      uid: 'creator_lucas_us',
      username: 'lucas_arena',
      displayName: 'Lucas Mercer',
      bio: 'Competitive FPS & tactical breakdowns every night.',
      avatarUrl: GENERATED_STREAM_COVERS.gaming,
      country: 'US',
      language: 'en' as const,
      gender: 'male' as const,
      followersCount: 12300,
      roomId: 'room_official_gaming_us',
      roomTitle: 'Ranked Arena Finals · Pro Tactics Q&A',
      category: 'gaming' as const,
      viewerCount: 2150,
      likesCount: 5400,
      coverUrl: GENERATED_STREAM_COVERS.gaming,
    },
    {
      uid: 'creator_maya_jp',
      username: 'maya_walks',
      displayName: 'Maya Sato',
      bio: 'Caminhadas noturnas ao vivo por Tóquio e gastronomia local.',
      avatarUrl: GENERATED_STREAM_COVERS.travel,
      country: 'JP',
      language: 'pt' as const,
      gender: 'female' as const,
      followersCount: 6410,
      roomId: 'room_official_travel_jp',
      roomTitle: 'Caminhada Noturna em Shinjuku Após a Chuva',
      category: 'travel' as const,
      viewerCount: 780,
      likesCount: 1940,
      coverUrl: GENERATED_STREAM_COVERS.travel,
    },
    {
      uid: 'creator_daniel_pt',
      username: 'daniel_acustico',
      displayName: 'Daniel Costa',
      bio: 'Sessões acústicas de voz e violão diretamente de Lisboa.',
      avatarUrl: GENERATED_STREAM_COVERS.acoustic,
      country: 'PT',
      language: 'pt' as const,
      gender: 'male' as const,
      followersCount: 3890,
      roomId: 'room_official_acoustic_pt',
      roomTitle: 'Sessão Acústica em Lisboa · Pedidos ao Vivo',
      category: 'music' as const,
      viewerCount: 620,
      likesCount: 1480,
      coverUrl: GENERATED_STREAM_COVERS.acoustic,
    },
  ];

  try {
    const batch = writeBatch(db);
    for (const item of creators) {
      batch.set(doc(db, 'users', item.uid), {
        uid: item.uid,
        username: item.username,
        displayName: item.displayName,
        bio: item.bio,
        avatarUrl: item.avatarUrl,
        country: item.country,
        language: item.language,
        role: 'creator',
        gender: item.gender,
        interestedIn: 'both',
        ageVerified18Plus: true,
        onboardingCompleted: true,
        isVerified: true,
        status: 'active',
        followersCount: item.followersCount,
        followingCount: 12,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'rooms', item.roomId), {
        hostId: item.uid,
        hostName: item.displayName,
        hostAvatar: item.avatarUrl,
        title: item.roomTitle,
        category: item.category,
        country: item.country,
        language: item.language,
        visibility: 'public',
        status: 'live',
        viewerCount: item.viewerCount,
        likesCount: item.likesCount,
        coverUrl: item.coverUrl,
        allowGuests: true,
        qualityPreset: 'auto',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(collection(db, 'audit_logs')), {
      actorId: adminUser.uid,
      actorEmail: adminEmail,
      action: 'seed_official_catalog',
      entityType: 'system',
      entityId: 'official_catalog',
      details: 'Catálogo inicial de criadores e salas publicado pelo administrador.',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return creators.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_official_catalog');
  }
}

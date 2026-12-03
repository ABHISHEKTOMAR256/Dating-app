export type ThemeMode = "light" | "dark" | "system";
export type MapThemeMode = "light" | "dark";

export interface PromptAnswer {
  prompt: string;
  answer: string;
  answerType?: "text" | "photo" | "voice";
  mediaPath?: string;
}

export interface ProfilePhoto {
  id: string;
  storagePath: string;
  order: number;
}

export interface ProfileMemeHighlight {
  memeId: string;
  reactionId: string;
}

export type VerificationState =
  | "Not Verified"
  | "Verification Pending"
  | "Verified"
  | "Verification Failed"
  | "Reverification Required"
  | "Manual Review Required";

export interface VerificationStatusRecord {
  uid: string;
  status: VerificationState;
  method: "video_liveness" | "accessible_manual" | "gemini_face_match";
  challengesCompleted?: string[];
  oneToOneConsent?: boolean;
  confidence?: number;
  spoofRisk?: "low" | "medium" | "high";
  reason?: string;
  modelUsed?: string;
  reviewedBy?: string;
  notes?: string;
  updatedAt: string;
}

export interface PrivateUserRecord {
  uid: string;
  email: string;
  emailDomain: string;
  campusId: string;
  campusName: string;
  dob: string; // YYYY-MM-DD (strictly private, never exposed publicly)
  ageVerified18Plus: boolean;
  onboardingComplete: boolean;
  isAdmin: boolean;
  suspended: boolean;
  suspensionReason?: string;
  fcmTokens?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PublicProfile {
  uid: string;
  firstName: string;
  age: number; // Derived from DOB; DOB itself is never exposed
  campusId: string;
  campusName: string;
  verifiedStudent: boolean;
  videoVerified?: boolean;
  verificationStatus?: VerificationState;
  course: string;
  department?: string;
  academicYear: string;
  clubsAndSocieties?: string[];
  preferredCampusZones?: string[];
  genderIdentity: string;
  genderSelfDescribe?: string;
  sexualOrientation?: string;
  orientationSelfDescribe?: string;
  pronouns?: string;
  showGenderIdentity: boolean;
  showSexualOrientation: boolean;
  showPronouns: boolean;
  relationshipIntention: string;
  personalityTraits?: string[];
  loveLanguages?: string[];
  lifestyleTraits?: string[];
  communicationStyle?: string;
  musicPreferences?: string[];
  movieGenres?: string[];
  humourStyle?: string;
  idealDate?: string;
  interests: string[];
  bio: string;
  photos: ProfilePhoto[];
  prompts: PromptAnswer[];
  favoriteMemes?: ProfileMemeHighlight[];
  incognitoMode?: boolean;
  incognitoAlias?: string;
  activeBoostUntil?: string | null;
  lastActiveAt?: string;
  onlineStatus?: "online" | "offline";
  checkedInPlaceId?: string | null;
  approxRegion?: string;
  locationShared?: boolean;
  approxLocation?: { lat: number; lng: number; updatedAt: string } | null;
  showActivityStatus?: boolean;
  active: boolean;
  paused: boolean;
  updatedAt: string;
}

export interface CompatibilityExplanation {
  score: number;
  label: string; // e.g. "87% Vibe Match"
  sharedInterests: string[];
  sharedMemesCount: number;
  reasons: string[];
}

/** Sanitized profile returned by server APIs to other verified students */
export interface DiscoverableProfile {
  uid: string;
  firstName: string;
  age: number;
  campusId: string;
  campusName: string;
  verifiedStudent: boolean;
  videoVerified?: boolean;
  course: string;
  department?: string;
  academicYear: string;
  clubsAndSocieties?: string[];
  genderIdentity?: string;
  sexualOrientation?: string;
  pronouns?: string;
  relationshipIntention: string;
  personalityTraits?: string[];
  loveLanguages?: string[];
  lifestyleTraits?: string[];
  communicationStyle?: string;
  musicPreferences?: string[];
  movieGenres?: string[];
  humourStyle?: string;
  idealDate?: string;
  interests: string[];
  bio: string;
  photos: ProfilePhoto[];
  prompts: PromptAnswer[];
  favoriteMemes?: ProfileMemeHighlight[];
  isBoosted?: boolean;
  isOnline?: boolean;
  checkedInPlaceId?: string | null;
  approxRegion?: string;
  distanceMeters?: number;
  distanceLabel?: string;
  compatibility?: CompatibilityExplanation;
}

export interface PreferenceDealbreakers {
  ageRange?: boolean;
  gender?: boolean;
  relationshipIntention?: boolean;
  academicYear?: boolean;
  lifestyle?: boolean;
}

export interface UserPreferences {
  uid: string;
  interestedInGenders: string[];
  openToAllGenders: boolean;
  ageRange: {
    min: number;
    max: number;
  };
  academicYears: string[];
  courses: string[];
  departments?: string[];
  interests: string[];
  relationshipIntentions: string[];
  preferredPersonality?: string[];
  preferredLoveLanguages?: string[];
  preferredLifestyle?: string[];
  preferredMusic?: string[];
  preferredMovies?: string[];
  preferredHumour?: string[];
  preferredDates?: string[];
  dealbreakers?: PreferenceDealbreakers;
  incognitoMode?: boolean;
  allowMessageRequests?: boolean;
  showReadReceipts?: boolean;
  showActivityStatus?: boolean;
  memeNotificationsEnabled?: boolean;
  lockScreenPersonalizedPreview?: boolean;
  theme: ThemeMode;
  mapTheme: MapThemeMode;
  updatedAt: string;
}

export type LikeTargetType =
  | "profile"
  | "photo"
  | "prompt"
  | "meme"
  | "voice_prompt";

export type LikeKind = "like" | "super_like" | "crush";

export interface LikeRecord {
  id: string;
  fromUid: string;
  toUid: string;
  campusId: string;
  targetType: LikeTargetType;
  likeKind?: LikeKind;
  targetPhotoId?: string;
  targetPromptIndex?: number;
  targetPromptQuestion?: string;
  targetPromptAnswer?: string;
  targetMemeId?: string;
  reactionStyle?: string;
  comment?: string;
  status: "pending" | "accepted" | "declined";
  createdAt: string;
  updatedAt: string;
}

export interface IncomingLikeItem {
  like: LikeRecord;
  sender: DiscoverableProfile;
}

export interface MatchRecord {
  id: string;
  users: [string, string];
  campusId: string;
  active: boolean;
  memeMatchHeadline?: string;
  memeIllustrationTag?: string;
  createdAt: string;
  updatedAt: string;
  otherProfile?: DiscoverableProfile;
  conversationId: string;
}

export type ConversationChannel = "primary" | "general";

export interface ConversationRecord {
  id: string;
  matchId: string;
  participants: [string, string];
  campusId: string;
  channel: ConversationChannel;
  active: boolean;
  aliases?: Record<string, string>;
  identityRevealedBy?: string[];
  lastMessageText?: string;
  lastMessageSenderId?: string;
  lastMessageAt?: string;
  unreadCounts: Record<string, number>;
  typing: Record<string, boolean>;
  lastReadAt: Record<string, string>;
  updatedAt: string;
}

export interface SharedPlacePayload {
  placeId: string;
  name: string;
  category: string;
  description: string;
  lat: number;
  lng: number;
  landmark?: string;
}

export interface MessageReplyPreview {
  messageId: string;
  senderId: string;
  text: string;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  participants: [string, string];
  senderId: string;
  type: "text" | "campus_place" | "image" | "voice" | "meme";
  text: string;
  mediaPath?: string;
  memeId?: string;
  placePayload?: SharedPlacePayload;
  replyTo?: MessageReplyPreview;
  reactions?: Record<string, string>; // uid -> emoji
  deleted?: boolean;
  readBy: string[];
  createdAt: string;
}

export interface MessageRequestRecord {
  id: string;
  fromUid: string;
  toUid: string;
  campusId: string;
  text: string;
  viaIncognito?: boolean;
  fromAlias?: string;
  status: "pending" | "accepted" | "declined" | "ignored";
  createdAt: string;
  updatedAt: string;
  senderProfile?: DiscoverableProfile;
}

export type CampusPlaceCategory =
  | "cafe"
  | "meeting_spot"
  | "library"
  | "sports_ground"
  | "restaurant"
  | "landmark"
  | "event_spot"
  | "date_spot";

export interface CampusPlace {
  id: string;
  campusId: string;
  name: string;
  category: CampusPlaceCategory;
  description: string;
  landmark?: string;
  openHours?: string;
  lat: number;
  lng: number;
  distanceMeters?: number;
  distanceLabel?: string;
  active: boolean;
  createdAt?: string;
}

export interface SubscriptionRecord {
  uid: string;
  status: "trial" | "active" | "cancelled" | "expired";
  planCode: string;
  monthlyPriceInr: number;
  trialStartAt: string;
  trialEndAt: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  nextBillingDate?: string;
  razorpaySubscriptionId?: string;
  autopayAuthorized?: boolean;
  cancelAtPeriodEnd?: boolean;
  boostsUsedThisPeriod?: number;
  superLikesUsedThisPeriod?: number;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  uid: string;
  amountInr: number;
  currency: string;
  provider: "razorpay";
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  status: "created" | "captured" | "failed" | "refunded";
  method?: string;
  receiptNumber: string;
  createdAt: string;
}

export interface ProfileBoostRecord {
  id: string;
  uid: string;
  campusId: string;
  startedAt: string;
  expiresAt: string;
  durationMinutes: number;
  impressions: number;
  likesGenerated: number;
  active: boolean;
}

export interface NotificationRecord {
  id: string;
  uid: string;
  type: "meme_match" | "trial_expiry" | "renewal" | "security_alert" | "like";
  neutralTitle: string;
  personalizedTitle?: string;
  body: string;
  illustrationTag?: string;
  link?: string;
  read: boolean;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  reporterUid: string;
  reportedUid: string;
  campusId: string;
  reason: string;
  details?: string;
  status: "open" | "reviewed" | "action_taken" | "dismissed";
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
}

export interface SecurityEventRecord {
  id: string;
  uid: string;
  eventType: "login" | "suspicious_login" | "password_reset" | "account_deletion";
  country?: string;
  region?: string;
  city?: string;
  userAgent?: string;
  createdAt: string;
}

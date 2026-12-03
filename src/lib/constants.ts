export {
  ALL_PROMPT_TEXTS,
  PROMPT_CATEGORIES,
  PROMPTS_CATALOG,
} from "./prompts-catalog";
export {
  CURATED_MEMES,
  MEME_CATEGORIES,
  MEME_MATCH_NOTIFICATIONS,
  MEME_REACTIONS,
} from "./memes-catalog";

export const GENDER_IDENTITIES = [
  "Man",
  "Woman",
  "Trans Man",
  "Trans Woman",
  "Non-Binary",
  "Genderfluid",
  "Agender",
  "Genderqueer",
  "Self-Describe",
  "Prefer Not to Say",
] as const;

export const SEXUAL_ORIENTATIONS = [
  "Straight",
  "Gay",
  "Lesbian",
  "Bisexual",
  "Pansexual",
  "Asexual",
  "Demisexual",
  "Queer",
  "Questioning",
  "Self-Describe",
  "Prefer Not to Say",
] as const;

export const DATING_PREFERENCE_IDENTITIES = [
  "Man",
  "Woman",
  "Trans Man",
  "Trans Woman",
  "Non-Binary",
  "Genderfluid",
  "Agender",
  "Genderqueer",
  "Self-Describe",
] as const;

export const ACADEMIC_YEARS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
  "5th Year",
  "Postgraduate",
  "PhD",
] as const;

export const RELATIONSHIP_INTENTIONS = [
  "Long-term relationship",
  "Short-term dating",
  "Serious relationship",
  "Casual dating",
  "Friends first",
  "Exploring my options",
  "Friendship",
  "Still figuring it out",
] as const;

export const PERSONALITY_PREFERENCES = [
  "Introvert",
  "Extrovert",
  "Ambivert",
  "Romantic",
  "Sarcastic",
  "Funny",
  "Calm",
  "Adventurous",
  "Intellectual",
  "Emotionally expressive",
  "Spontaneous",
  "Ambitious",
  "Nerdy",
  "Creative",
] as const;

export const LOVE_LANGUAGES = [
  "Quality Time",
  "Physical Touch",
  "Words of Affirmation",
  "Acts of Service",
  "Receiving Gifts",
] as const;

export const LIFESTYLE_PREFERENCES = [
  "Vegetarian",
  "Vegan",
  "Non-Vegetarian",
  "Fitness enthusiast",
  "Gym lover",
  "Night owl",
  "Early bird",
  "Coffee person",
  "Tea person",
  "Gaming enthusiast",
  "Movie lover",
  "Music lover",
  "Book lover",
  "Traveller",
  "Foodie",
  "Pet lover",
  "Coding enthusiast",
] as const;

export const COMMUNICATION_STYLES = [
  "Fast texter & voice notes",
  "Deep late-night conversations",
  "Meme-first communicator",
  "In-person coffee over texting",
  "Balanced & relaxed",
] as const;

export const MUSIC_PREFERENCES = [
  "Bollywood",
  "Indie & Lo-Fi",
  "Punjabi",
  "Pop & R&B",
  "Hip-Hop & Rap",
  "Rock & Alt",
  "EDM & Electronic",
  "Classical & Acoustic",
  "K-Pop",
] as const;

export const MOVIE_GENRES = [
  "Rom-Coms",
  "Bollywood Classics",
  "Sci-Fi & Thrillers",
  "Anime & Animation",
  "Indie & Art Cinema",
  "Comedy",
  "Mystery & Crime",
  "Documentaries",
] as const;

export const HUMOUR_STYLES = [
  "Dry & Sarcastic",
  "Wholesome & Goofy",
  "Desi & Bollywood",
  "Dark & Absurd",
  "Brainrot & Gen-Z",
  "Witty Banter",
] as const;

export const IDEAL_DATE_PREFERENCES = [
  "Coffee & Campus Walk",
  "Food Court & Ice Cream",
  "Library Study Date",
  "Sunset Lawn Conversation",
  "Badminton or Sports Match",
  "Campus Cultural Event",
] as const;

export const CAMPUS_INTERESTS = [
  "Coffee walks",
  "Indie music",
  "Hackathons",
  "Photography",
  "Chai & deep talks",
  "Badminton",
  "Theatre & drama",
  "Book clubs",
  "Gym & fitness",
  "Film cinema",
  "Poetry",
  "Volunteering",
  "Debate",
  "Cycling",
  "Sketching",
  "Cooking",
  "Live concerts",
  "Stargazing",
  "UI/UX & design",
  "Travel",
] as const;

export const LIKE_REACTION_STYLES = [
  "You passed my vibe check.",
  "Your humour is elite.",
  "Coffee together?",
  "Your music taste deserves respect.",
  "This prompt is literally me.",
  "Okay, that's a green flag.",
] as const;

export const HINGE_PROMPTS = [
  "My ideal first date would be...",
  "My green flag is...",
  "My favourite campus spot...",
  "My biggest delulu moment...",
  "Together we could...",
  "The way to win me over is...",
  "A story that perfectly describes me...",
  "My Roman Empire is...",
  "One thing I wish people understood about me...",
] as const;

export const CAMPUS_PLACE_CATEGORIES = [
  { id: "cafe", label: "Coffee Dates" },
  { id: "meeting_spot", label: "Golden Hour Spots" },
  { id: "library", label: "Study Dates" },
  { id: "sports_ground", label: "Active & Chill" },
  { id: "restaurant", label: "Food & Chai" },
  { id: "landmark", label: "Campus Icons" },
  { id: "event_spot", label: "Night Hangouts" },
  { id: "date_spot", label: "Romantic Walks" },
] as const;

export const QUICK_EMOJIS = [
  "😊",
  "✨",
  "💜",
  "🌸",
  "☕",
  "🫶",
  "😂",
  "🤍",
  "📍",
  "🎉",
  "🌷",
  "🙌",
  "💀",
  "🔥",
  "🫠",
  "🤝",
] as const;

export const REPORT_REASONS = [
  "Fake or impersonated student profile",
  "Harassment or abusive messages",
  "Inappropriate or explicit photographs",
  "Spam or promotional solicitation",
  "Underage user concern",
  "Offline safety concern",
  "Offensive meme or prompt content",
] as const;

export const DEFAULT_SUBSCRIPTION_CONFIG = {
  trialMonths: 3,
  monthlyPriceInr: 99,
  monthlyBoostAllowance: 3,
  monthlySuperLikeAllowance: 10,
  boostDurationMinutes: 45,
} as const;

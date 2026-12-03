export const MEME_CATEGORIES = [
  "Gen Z humour",
  "Bollywood memes",
  "Desi memes",
  "Engineering memes",
  "Coding memes",
  "College life",
  "Hostel life",
  "Exam memes",
  "Relationship humour",
  "Situationship humour",
  "Delulu humour",
  "Introvert humour",
  "Sarcasm",
  "Wholesome memes",
  "Absurd humour",
  "Brainrot memes",
  "Finance and broke-student memes",
  "Gym memes",
  "Anime memes",
  "Gaming memes",
  "LGBTQIA+ friendly humour",
  "Romantic memes",
  "Corporate humour",
  "Sigma and aura memes",
] as const;

export type MemeCategory = (typeof MEME_CATEGORIES)[number];

export const MEME_REACTIONS = [
  { id: "literally_me", emoji: "😂", label: "Literally Me" },
  { id: "im_dead", emoji: "💀", label: "I'm Dead" },
  { id: "too_real", emoji: "😭", label: "Too Real" },
  { id: "love_this", emoji: "❤️", label: "Love This" },
  { id: "same_vibe", emoji: "🤝", label: "Same Vibe" },
  { id: "red_flag", emoji: "🚩", label: "Red Flag" },
  { id: "green_flag", emoji: "💚", label: "Green Flag" },
  { id: "delulu", emoji: "🫠", label: "Delulu" },
  { id: "absolute_cinema", emoji: "🔥", label: "Absolute Cinema" },
  { id: "us_moment", emoji: "🤡", label: "Us Moment" },
] as const;

export type MemeReactionId = (typeof MEME_REACTIONS)[number]["id"];

export interface MemeCatalogItem {
  id: string;
  category: MemeCategory;
  title: string;
  topText: string;
  bottomText: string;
  tag: string;
  accentFrom: string;
  accentTo: string;
}

export const CURATED_MEMES: MemeCatalogItem[] = [
  {
    id: "meme-genz-1",
    category: "Gen Z humour",
    title: "Texting Back Energy",
    topText: "Me: 'Sorry just saw this!'",
    bottomText: "Also me: watched 47 reels while ignoring the notification",
    tag: "chronically online",
    accentFrom: "#6E1E3C",
    accentTo: "#8A6FD1",
  },
  {
    id: "meme-bollywood-1",
    category: "Bollywood memes",
    title: "Main Character Rain",
    topText: "Expecting a slow-motion Yash Raj entry on campus",
    bottomText: "Reality: sprinting through puddle with wet lab file",
    tag: "filmy heart",
    accentFrom: "#9E2A55",
    accentTo: "#E87BA4",
  },
  {
    id: "meme-desi-1",
    category: "Desi memes",
    title: "Chai Over Everything",
    topText: "'Let's talk about our feelings'",
    bottomText: "'Hold on, first let me order two cutting chai'",
    tag: "desi romance",
    accentFrom: "#7A2840",
    accentTo: "#C9855A",
  },
  {
    id: "meme-eng-1",
    category: "Engineering memes",
    title: "75% Attendance Math",
    topText: "Calculating exact classes I can skip while staying at 75.02%",
    bottomText: "NASA scientists could never",
    tag: "attendance math",
    accentFrom: "#513075",
    accentTo: "#9B355C",
  },
  {
    id: "meme-coding-1",
    category: "Coding memes",
    title: "Production vs Feelings",
    topText: "Me debugging a missing semicolon for 3 hours",
    bottomText: "Also me refusing to send the first text",
    tag: "syntax error",
    accentFrom: "#2B223D",
    accentTo: "#7D5BBF",
  },
  {
    id: "meme-college-1",
    category: "College life",
    title: "8 AM Lecture Delusion",
    topText: "Setting 6 alarms for the 8 AM class",
    bottomText: "Waking up at 11:15 AM feeling oddly refreshed",
    tag: "campus routine",
    accentFrom: "#6E1E3C",
    accentTo: "#D96B94",
  },
  {
    id: "meme-hostel-1",
    category: "Hostel life",
    title: "Midnight Maggi Economy",
    topText: "Hostel kettle at 1:30 AM",
    bottomText: "Suddenly 6 people appear out of thin air",
    tag: "hostel diplomacy",
    accentFrom: "#5D2E6B",
    accentTo: "#D97B93",
  },
  {
    id: "meme-exam-1",
    category: "Exam memes",
    title: "Syllabus Coverage",
    topText: "Friend: 'How much syllabus is left?'",
    bottomText: "Me: 'Wait, which subject is tomorrow?'",
    tag: "one-night stand",
    accentFrom: "#44224A",
    accentTo: "#A9325C",
  },
  {
    id: "meme-rel-1",
    category: "Relationship humour",
    title: "Share Your Fries",
    topText: "'I'm not hungry, don't order for me'",
    bottomText: "Proceeds to eat 68% of your fries",
    tag: "taxation",
    accentFrom: "#8C264C",
    accentTo: "#E295B8",
  },
  {
    id: "meme-situationship-1",
    category: "Situationship humour",
    title: "Status Update",
    topText: "Holding hands at Unipolis + sharing playlists",
    bottomText: "Still calling each other 'bro' in public",
    tag: "send help",
    accentFrom: "#6A367A",
    accentTo: "#C94674",
  },
  {
    id: "meme-delulu-1",
    category: "Delulu humour",
    title: "Eye Contact Math",
    topText: "They glanced near my general direction for 0.4 seconds",
    bottomText: "Already planning our matching convocation fits",
    tag: "trululu soon",
    accentFrom: "#7D5BBF",
    accentTo: "#E58CB3",
  },
  {
    id: "meme-introvert-1",
    category: "Introvert humour",
    title: "Social Battery 4%",
    topText: "Agreed to go out because I was feeling brave on Tuesday",
    bottomText: "Friday me staring at the ceiling regretting everything",
    tag: "cozy indoors",
    accentFrom: "#3C2D56",
    accentTo: "#9A7FD1",
  },
  {
    id: "meme-sarcasm-1",
    category: "Sarcasm",
    title: "Surprise Quiz Joy",
    topText: "Professor: 'Today's quiz will be fun and easy!'",
    bottomText: "Narrator: It was neither fun nor easy.",
    tag: "dry wit",
    accentFrom: "#4B213A",
    accentTo: "#8F5A8D",
  },
  {
    id: "meme-wholesome-1",
    category: "Wholesome memes",
    title: "Golden Green Flag",
    topText: "When someone remembers the tiny detail you mentioned",
    bottomText: "Two weeks ago during a 5-minute walk",
    tag: "soft heart",
    accentFrom: "#6E1E3C",
    accentTo: "#5A8F7B",
  },
  {
    id: "meme-absurd-1",
    category: "Absurd humour",
    title: "Brain Cells Meeting",
    topText: "My last two brain cells arguing at 2 AM",
    bottomText: "About whether penguins have knees",
    tag: "no thoughts",
    accentFrom: "#60398A",
    accentTo: "#D96B94",
  },
  {
    id: "meme-brainrot-1",
    category: "Brainrot memes",
    title: "Aura Audit",
    topText: "Tripping on flat pavement right in front of my crush",
    bottomText: "-10,000 aura, immediate transfer request",
    tag: "aura recovery",
    accentFrom: "#32244D",
    accentTo: "#C94674",
  },
  {
    id: "meme-finance-1",
    category: "Finance and broke-student memes",
    title: "Month-End UPI Check",
    topText: "Ordering iced matcha like a CEO on the 1st",
    bottomText: "Checking UPI balance with one eye closed on the 24th",
    tag: "₹99 budget",
    accentFrom: "#6E1E3C",
    accentTo: "#8A6F4D",
  },
  {
    id: "meme-gym-1",
    category: "Gym memes",
    title: "Leg Day Romance",
    topText: "Looking for someone who motivates me on leg day",
    bottomText: "Instead of letting me order waffles instead",
    tag: "protein & peace",
    accentFrom: "#462A5E",
    accentTo: "#B83B66",
  },
  {
    id: "meme-anime-1",
    category: "Anime memes",
    title: "Slice of Life Arc",
    topText: "Waiting for my campus romance arc",
    bottomText: "Currently stuck in the filler exam episode",
    tag: "shonen patience",
    accentFrom: "#56337A",
    accentTo: "#E06D94",
  },
  {
    id: "meme-gaming-1",
    category: "Gaming memes",
    title: "Co-op Partner",
    topText: "'One more match and then I'll sleep'",
    bottomText: "Sun rising outside the hostel window",
    tag: "player 2",
    accentFrom: "#2C2342",
    accentTo: "#9D7BE0",
  },
  {
    id: "meme-lgbtq-1",
    category: "LGBTQIA+ friendly humour",
    title: "Pride & Iced Coffee",
    topText: "Walking across campus at 2x speed",
    bottomText: "With iced coffee in hand and zero sense of direction",
    tag: "queer joy",
    accentFrom: "#7D5BBF",
    accentTo: "#D96B94",
  },
  {
    id: "meme-romantic-1",
    category: "Romantic memes",
    title: "Soft Launch Energy",
    topText: "Two cups on a café table in my story",
    bottomText: "Half the campus trying to identify the sleeve",
    tag: "soft launch",
    accentFrom: "#8B224B",
    accentTo: "#F095B8",
  },
  {
    id: "meme-corp-1",
    category: "Corporate humour",
    title: "Internship Email",
    topText: "'Hope this email finds you well'",
    bottomText: "How the email actually found me: crying over placements",
    tag: "per my last",
    accentFrom: "#3D2B4C",
    accentTo: "#8763A8",
  },
  {
    id: "meme-sigma-1",
    category: "Sigma and aura memes",
    title: "Positive Aura Only",
    topText: "Holding the elevator door for someone running late",
    bottomText: "+5,000 effortless campus aura",
    tag: "kindness maxxing",
    accentFrom: "#522546",
    accentTo: "#8A6FD1",
  },
];

export const MEME_MATCH_NOTIFICATIONS = [
  "Money follows me, brother. Apparently, so does your vibe.",
  "Absolute Cinema. You just matched.",
  "Delulu finally became trululu.",
  "This is not a situationship yet.",
  "Bro found their person.",
  "The algorithm finally cooked.",
  "Same brain cell detected.",
  "Your campus love story just unlocked.",
  "Attendance low, compatibility high.",
  "Two engineers. Zero social skills. One match.",
  "Your love-life patch update is available.",
  "This match has positive aura.",
  "From meme sharing to potentially oversharing.",
  "Plot twist: They liked you back.",
  "Canon event unlocked.",
  "Your villain era has been interrupted.",
  "It's giving mutual feelings.",
  "Two introverts have entered the chat.",
  "The universe has entered the group chat.",
  "Your academic comeback now has competition.",
] as const;

export function pickMemeMatchNotification(params: {
  sharedMemeCategories?: string[];
  sharedCourses?: string[];
  seed?: string;
}): { headline: string; illustrationTag: string } {
  const cats = params.sharedMemeCategories || [];
  if (cats.includes("Engineering memes") || cats.includes("Coding memes")) {
    return {
      headline: "Two engineers. Zero social skills. One match.",
      illustrationTag: "Engineering & Coding Vibe",
    };
  }
  if (cats.includes("Delulu humour")) {
    return {
      headline: "Delulu finally became trululu.",
      illustrationTag: "Delulu Certified",
    };
  }
  if (cats.includes("Introvert humour")) {
    return {
      headline: "Two introverts have entered the chat.",
      illustrationTag: "Low Battery, High Vibe",
    };
  }
  if (cats.includes("Situationship humour")) {
    return {
      headline: "This is not a situationship yet.",
      illustrationTag: "Plot Twist",
    };
  }
  if (cats.includes("Finance and broke-student memes")) {
    return {
      headline: "Money follows me, brother. Apparently, so does your vibe.",
      illustrationTag: "Campus Economics",
    };
  }

  const hash = (params.seed || "velvet")
    .split("")
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const headline =
    MEME_MATCH_NOTIFICATIONS[hash % MEME_MATCH_NOTIFICATIONS.length];
  return {
    headline,
    illustrationTag: cats[0] || "Absolute Cinema",
  };
}

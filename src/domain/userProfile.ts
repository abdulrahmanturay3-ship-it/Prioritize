import type { PeakFocus, UserPersona } from './types';

export interface PersonalIdentityProfile {
  bio: string;
  avatarUrl: string;
  careerRole: string;
  hobbies: string[];
  likes: string[];
  motto: string;
  motionShakeQuickAdd: boolean;
  motionTiltDepth: boolean;
  motionFaceDownZen: boolean;
}

export const HOBBY_CATALOG = [
  'Gym',
  'Reading',
  'Music',
  'Running',
  'Cooking',
  'Gaming',
  'Photography',
  'Travel',
  'Writing',
  'Sports',
] as const;

export const LIKES_CATALOG = [
  'Quiet mornings',
  'Coffee walks',
  'Short sprints',
  'Deep playlists',
  'Visual streaks',
  'Evening unwind',
] as const;

const STORAGE_KEY = 'prioritize_personal_identity_v1';

export function isValidAvatarDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value === '') return true;
  return (
    value.length <= 55_000 &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
  );
}

export function createDefaultIdentityProfile(persona?: UserPersona): PersonalIdentityProfile {
  const defaultRole: Record<UserPersona, string> = {
    WORKER: 'Product Specialist',
    FREELANCER: 'Independent Consultant',
    ARTIST: 'Creative Designer',
    STUDENT: 'University Student',
    FOUNDER: 'Founder & Builder',
    CUSTOM: 'Personal Planner',
  };
  return {
    bio: '',
    avatarUrl: '',
    careerRole: persona ? defaultRole[persona] : '',
    hobbies: [],
    likes: ['Quiet mornings'],
    motto: 'One calm focus block at a time.',
    motionShakeQuickAdd: true,
    motionTiltDepth: true,
    motionFaceDownZen: true,
  };
}

export function loadPersonalIdentityProfile(persona?: UserPersona): PersonalIdentityProfile {
  const fallback = createDefaultIdentityProfile(persona);
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersonalIdentityProfile>;
    return {
      bio: typeof parsed.bio === 'string' ? parsed.bio.slice(0, 280) : fallback.bio,
      avatarUrl: isValidAvatarDataUrl(parsed.avatarUrl) ? parsed.avatarUrl : fallback.avatarUrl,
      careerRole: typeof parsed.careerRole === 'string' ? parsed.careerRole : fallback.careerRole,
      hobbies: Array.isArray(parsed.hobbies)
        ? parsed.hobbies.filter((x): x is string => typeof x === 'string').slice(0, 10)
        : fallback.hobbies,
      likes: Array.isArray(parsed.likes)
        ? parsed.likes.filter((x): x is string => typeof x === 'string').slice(0, 10)
        : fallback.likes,
      motto: typeof parsed.motto === 'string' ? parsed.motto : fallback.motto,
      motionShakeQuickAdd:
        typeof parsed.motionShakeQuickAdd === 'boolean'
          ? parsed.motionShakeQuickAdd
          : fallback.motionShakeQuickAdd,
      motionTiltDepth:
        typeof parsed.motionTiltDepth === 'boolean'
          ? parsed.motionTiltDepth
          : fallback.motionTiltDepth,
      motionFaceDownZen:
        typeof parsed.motionFaceDownZen === 'boolean'
          ? parsed.motionFaceDownZen
          : fallback.motionFaceDownZen,
    };
  } catch {
    return fallback;
  }
}

export function savePersonalIdentityProfile(
  profile: PersonalIdentityProfile
): PersonalIdentityProfile {
  const clean: PersonalIdentityProfile = {
    bio: (profile.bio ?? '').trim().slice(0, 280),
    avatarUrl: isValidAvatarDataUrl(profile.avatarUrl) ? profile.avatarUrl : '',
    careerRole: profile.careerRole.trim().slice(0, 80),
    hobbies: Array.from(new Set(profile.hobbies.map((h) => h.trim()).filter(Boolean))).slice(0, 10),
    likes: Array.from(new Set(profile.likes.map((l) => l.trim()).filter(Boolean))).slice(0, 10),
    motto: profile.motto.trim().slice(0, 140),
    motionShakeQuickAdd: Boolean(profile.motionShakeQuickAdd),
    motionTiltDepth: Boolean(profile.motionTiltDepth),
    motionFaceDownZen: Boolean(profile.motionFaceDownZen),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // Ignore storage quota issues
    }
  }
  return clean;
}

const PERSONA_NOUN_MAP: Record<string, string> = {
  'building a business': 'founder',
  studying: 'student',
  'working a job': '9-to-5 professional',
  '9 to 5 job': '9-to-5 professional',
  '9 to 5 work': '9-to-5 professional',
  freelancing: 'freelancer',
  creating: 'creative',
  'personal routine': 'daily planner',
};

/**
 * Generates an empathetic, human greeting during onboarding Step 4 so the user
 * feels understood before adding what is already on their mind.
 */
export function buildEmpatheticStarterMessage(params: {
  displayName: string;
  personaLabel: string;
  careerRole?: string;
  peakFocus: PeakFocus;
  hobbies?: string[];
}): string {
  const firstName = params.displayName.trim().split(/\s+/)[0] || '';
  const greeting = firstName ? `Got it, ${firstName}.` : 'All set.';
  const rawRole = params.careerRole?.trim() || params.personaLabel.trim();
  const roleLabel = PERSONA_NOUN_MAP[rawRole.toLowerCase()] ?? rawRole;
  const article = /^[aeiou]/i.test(roleLabel) ? 'an' : 'a';
  const peakPhrase =
    params.peakFocus === 'MORNING'
      ? 'sharpest in the morning'
      : params.peakFocus === 'EVENING'
        ? 'strongest later in the day'
        : 'steady through the daytime';

  const hobbyHint =
    params.hobbies && params.hobbies.length > 0
      ? ` We will also keep room for ${params.hobbies.slice(0, 2).join(' and ')}.`
      : '';

  return `${greeting} As ${article} ${roleLabel} who feels ${peakPhrase}, add whatever is already on your mind first with your own date and time.${hobbyHint}`;
}

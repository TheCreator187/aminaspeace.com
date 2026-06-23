import type { PitchSections } from "../content/training";
import { fetchTrainingProgress, saveTrainingProgress, type PitchDraft } from "./api";

const ONBOARDING_KEY = "purecap_onboarding_done";
const TRAINING_KEY = "purecap_training_progress";
const PITCH_KEY = "purecap_pitch_draft";

function userKey(user: string | null): string {
  return (user ?? "guest").trim().toLowerCase();
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function pitchToApi(pitch: PitchSections): PitchDraft {
  return {
    opening: pitch.opening,
    qualifying: pitch.qualifying,
    productFit: pitch.productFit,
    featuresBenefits: pitch.featuresBenefits,
    close: pitch.close,
  };
}

function pitchFromApi(pitch: PitchDraft): PitchSections {
  return {
    opening: pitch.opening ?? "",
    qualifying: pitch.qualifying ?? "",
    productFit: pitch.productFit ?? "",
    featuresBenefits: pitch.featuresBenefits ?? "",
    close: pitch.close ?? "",
  };
}

function applyLocal(user: string | null, data: {
  onboarding_completed: boolean;
  completed_modules: string[];
  pitch_draft: PitchSections;
}) {
  const key = userKey(user);
  const onboardMap = readJson<Record<string, boolean>>(ONBOARDING_KEY, {});
  onboardMap[key] = data.onboarding_completed;
  writeJson(ONBOARDING_KEY, onboardMap);

  const trainMap = readJson<Record<string, string[]>>(TRAINING_KEY, {});
  trainMap[key] = data.completed_modules;
  writeJson(TRAINING_KEY, trainMap);

  const pitchMap = readJson<Record<string, PitchSections>>(PITCH_KEY, {});
  pitchMap[key] = data.pitch_draft;
  writeJson(PITCH_KEY, pitchMap);
}

let syncTimer: ReturnType<typeof setTimeout> | null = null;
let pendingUser: string | null = null;

function scheduleSync(user: string | null) {
  if (!user) return;
  pendingUser = user;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    void pushProgressToServer(pendingUser);
  }, 600);
}

export async function pushProgressToServer(user: string | null): Promise<void> {
  if (!user) return;
  try {
    await saveTrainingProgress({
      onboarding_completed: hasCompletedOnboarding(user),
      completed_modules: [...getCompletedModules(user)],
      pitch_draft: pitchToApi(getPitchDraft(user)),
    });
  } catch {
    /* offline or unauthenticated — local cache remains */
  }
}

export async function hydrateTrainingFromServer(user: string | null): Promise<void> {
  if (!user) return;
  try {
    const remote = await fetchTrainingProgress();
    applyLocal(user, {
      onboarding_completed: remote.onboarding_completed,
      completed_modules: remote.completed_modules,
      pitch_draft: pitchFromApi(remote.pitch_draft),
    });
    window.dispatchEvent(new CustomEvent("training-hydrated", { detail: { user } }));
  } catch {
    /* use local cache */
  }
}

export function hasCompletedOnboarding(user: string | null): boolean {
  const map = readJson<Record<string, boolean>>(ONBOARDING_KEY, {});
  return Boolean(map[userKey(user)]);
}

export function completeOnboarding(user: string | null): void {
  const map = readJson<Record<string, boolean>>(ONBOARDING_KEY, {});
  map[userKey(user)] = true;
  writeJson(ONBOARDING_KEY, map);
  scheduleSync(user);
}

export function resetOnboarding(user: string | null): void {
  const map = readJson<Record<string, boolean>>(ONBOARDING_KEY, {});
  delete map[userKey(user)];
  writeJson(ONBOARDING_KEY, map);
  scheduleSync(user);
}

export function getCompletedModules(user: string | null): Set<string> {
  const map = readJson<Record<string, string[]>>(TRAINING_KEY, {});
  return new Set(map[userKey(user)] ?? []);
}

export function markModuleComplete(user: string | null, moduleId: string): void {
  const map = readJson<Record<string, string[]>>(TRAINING_KEY, {});
  const key = userKey(user);
  const set = new Set(map[key] ?? []);
  set.add(moduleId);
  map[key] = [...set];
  writeJson(TRAINING_KEY, map);
  scheduleSync(user);
}

export function trainingProgress(user: string | null, totalModules: number): number {
  if (totalModules <= 0) return 0;
  return Math.round((getCompletedModules(user).size / totalModules) * 100);
}

export function resetTrainingProgress(user: string | null): void {
  const map = readJson<Record<string, string[]>>(TRAINING_KEY, {});
  delete map[userKey(user)];
  writeJson(TRAINING_KEY, map);
  scheduleSync(user);
}

const EMPTY_PITCH: PitchSections = {
  opening: "",
  qualifying: "",
  productFit: "",
  featuresBenefits: "",
  close: "",
};

export function getPitchDraft(user: string | null): PitchSections {
  const map = readJson<Record<string, Partial<PitchSections>>>(PITCH_KEY, {});
  return { ...EMPTY_PITCH, ...map[userKey(user)] };
}

export function savePitchSection(
  user: string | null,
  section: keyof PitchSections,
  value: string,
): void {
  const map = readJson<Record<string, Partial<PitchSections>>>(PITCH_KEY, {});
  const key = userKey(user);
  map[key] = { ...EMPTY_PITCH, ...map[key], [section]: value };
  writeJson(PITCH_KEY, map);
  scheduleSync(user);
}

export function resetPitchDraft(user: string | null): void {
  const map = readJson<Record<string, Partial<PitchSections>>>(PITCH_KEY, {});
  delete map[userKey(user)];
  writeJson(PITCH_KEY, map);
  scheduleSync(user);
}

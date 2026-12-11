import { ensureRecruitIdToken } from './firebase';
import {
  sanitizeRecruitForm,
  assertSafeRecruitMarkdownBundle
} from './utils/markdownBuilder';

export const GEMINI_MODEL_NAME = 'gemini-2.5-flash';
export const hasLocalGeminiKey = false;

export async function enhanceRecruitPackageWithGemini(recruitForm, baseBundle) {
  const cleanForm = sanitizeRecruitForm(recruitForm);
  const idToken = await ensureRecruitIdToken({ allowInteractiveFallback: true });

  const res = await fetch('/api/gemini/recruit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`
    },
    body: JSON.stringify({ recruitForm: cleanForm })
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`Unexpected response from /api/gemini/recruit (HTTP ${res.status}).`);
  }

  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `Cloud Gemini HTTP ${res.status}`);
  }

  const verified = assertSafeRecruitMarkdownBundle({
    soulMd: data.soulMd,
    userMd: data.userMd,
    memoryMd: data.memoryMd,
    roadmapMd: data.roadmapMd
  });

  const combinedMd = `${verified.soulMd}\n\n---\n\n${verified.userMd}\n\n---\n\n${verified.memoryMd}\n\n---\n\n${verified.roadmapMd}`;

  return {
    ...verified,
    combinedMd,
    track: baseBundle?.track,
    modelUsed: data.model || GEMINI_MODEL_NAME,
    isAiEnhanced: true
  };
}
import { GoogleGenAI, Type } from '@google/genai';

const localApiKey = import.meta.env.VITE_GEMINI_API_KEY || '';
export const GEMINI_MODEL_NAME = import.meta.env.VITE_GEMINI_MODEL || 'gemini-4-carbon';

export const hasLocalGeminiKey = Boolean(
  localApiKey && !localApiKey.includes('PASTE_GEMINI_API_KEY')
);

export async function enhanceRecruitPackageWithGemini(recruitForm, baseBundle) {
  try {
    const res = await fetch('/api/gemini/recruit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recruitForm, baseBundle })
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Cloud Gemini HTTP ${res.status}`);
      }
      const combinedMd = `${data.soulMd}\n\n---\n\n${data.userMd}\n\n---\n\n${data.memoryMd}\n\n---\n\n${data.roadmapMd}`;
      return {
        soulMd: data.soulMd,
        userMd: data.userMd,
        memoryMd: data.memoryMd,
        roadmapMd: data.roadmapMd,
        combinedMd,
        track: baseBundle.track,
        modelUsed: data.model || GEMINI_MODEL_NAME,
        isAiEnhanced: true
      };
    }
  } catch (cloudErr) {
    if (!hasLocalGeminiKey) {
      throw cloudErr;
    }
  }

  const aiClient = new GoogleGenAI({ apiKey: localApiKey });
  const response = await aiClient.models.generateContent({
    model: GEMINI_MODEL_NAME,
    contents: `Tailor this Midnight City OMNICorp Recruit Markdown Bundle for ${recruitForm.handle || '@Recruit'} (${recruitForm.agentName || 'OMNI_Operative'}), Track: ${baseBundle.track.label}, Skills: Hacking ${recruitForm.hackingLvl} / Infiltration ${recruitForm.infiltrationLvl} / Engineering ${recruitForm.engineeringLvl}, Goal: ${recruitForm.customGoal || 'Phygital NFC Bridge + 5-slot Trade Hall Crystal scaling'}.\n\n${baseBundle.combinedMd}`,
    config: {
      temperature: 0.65,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          soulMd: { type: Type.STRING },
          userMd: { type: Type.STRING },
          memoryMd: { type: Type.STRING },
          roadmapMd: { type: Type.STRING }
        },
        required: ['soulMd', 'userMd', 'memoryMd', 'roadmapMd']
      }
    }
  });

  const rawText = typeof response.text === 'function' ? response.text() : response.text;
  const parsed = JSON.parse(rawText);
  const combinedMd = `${parsed.soulMd}\n\n---\n\n${parsed.userMd}\n\n---\n\n${parsed.memoryMd}\n\n---\n\n${parsed.roadmapMd}`;

  return {
    ...parsed,
    combinedMd,
    track: baseBundle.track,
    modelUsed: GEMINI_MODEL_NAME,
    isAiEnhanced: true
  };
}

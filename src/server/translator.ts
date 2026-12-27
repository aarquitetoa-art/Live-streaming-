import { GoogleGenAI } from '@google/genai';

const ALLOWED_LANGUAGES: Record<string, string> = {
  pt: 'Portuguese',
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  ja: 'Japanese',
};

export function isSupportedTargetLanguage(lang: string): boolean {
  return Object.prototype.hasOwnProperty.call(ALLOWED_LANGUAGES, lang);
}

export async function translateMessageText(text: string, targetLang: string): Promise<string> {
  const cleanText = text.trim();
  if (!cleanText || cleanText.length > 500) {
    throw new Error('Message text must be between 1 and 500 characters.');
  }
  if (!isSupportedTargetLanguage(targetLang)) {
    throw new Error('Unsupported target language.');
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Translation service is not configured on the server (GEMINI_API_KEY missing).');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    system_instruction: `You are a concise real-time live-stream chat translator. Translate the user's message naturally into ${ALLOWED_LANGUAGES[targetLang]}. Return ONLY the translated text without quotes, commentary, or explanations.`,
    input: cleanText,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const translated = interaction.output_text?.trim();
  if (!translated) {
    throw new Error('Translation service returned an empty response.');
  }
  return translated;
}

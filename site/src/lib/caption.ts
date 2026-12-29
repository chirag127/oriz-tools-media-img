import type { LoadedImage } from './canvas'
import { toDataURL } from './canvas'

export async function generateCaption(img: LoadedImage): Promise<{ text: string; error: string }> {
  try {
    // Keep the optional provider module behind the user's Generate alt-text action.
    const { createAiClient } = await import('@chirag127/oriz-ai')
    const dataUrl = await toDataURL(img, 512, 'jpeg', 65)
    const out = await createAiClient().chat({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Write one concise, descriptive alt-text sentence (max 18 words) for this image. Plain text only, no quotes.' },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        },
      ],
    }).text
    return { text: out.trim(), error: '' }
  } catch {
    return { text: '', error: 'AI unavailable right now — all providers busy. Core tools still work.' }
  }
}

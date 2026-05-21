import OpenAI from 'openai';
import dotenv from "dotenv";

dotenv.config();

let client: OpenAI | null = null;

function getOpenRouterClient() {
  if (!client) {
    const apiKey = process.env.OPEN_ROUTER_API_KEY;
    if (!apiKey) {
      throw new Error("Missing OPEN_ROUTER_API_KEY environment variable");
    }
    client = new OpenAI({
      baseURL: 'https://openrouter.ai/api/v1',
      apiKey,
    });
  }
  return client;
}

export async function judgeContext(prompt: string): Promise<string> {
  const clientInstance = getOpenRouterClient();
  try {
    const response = await clientInstance.chat.completions.create({
      model: 'google/gemma-4-31b-it:free',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 500,
    });
    
    return response.choices[0].message.content as string;
  } catch (error: any) {
    if (error.status === 429) {
      try {
        const retryResponse = await clientInstance.chat.completions.create({
          model: 'openai/gpt-oss-20b:free',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.1,
          max_tokens: 500,
        });
        return retryResponse.choices[0].message.content as string;
      } catch (retryError: any) {
        throw new Error(`OpenRouter retry error: ${retryError.message}`);
      }
    }
    throw new Error(`OpenRouter error: ${error.message}`);
  }
}

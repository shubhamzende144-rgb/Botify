export type ConversationIntent = "greeting" | "casual" | "product" | "knowledge";

const GREETING = /^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening))(?:\s+(?:there|bot))?[!,.\s]*$/i;
const CASUAL = /^(?:how are you|how(?:'s| is) it going|what(?:'s| is) up|thanks|thank you)[!?.\s]*$/i;
const PRODUCT = /\b(?:recommend|recommendation|product|item|buy|shop|catalog|catalogue|looking for|under \$?\d+)\b/i;

/** Keep conversational messages out of retrieval without guessing business facts. */
export function classifyIntent(question: string): ConversationIntent {
  if (GREETING.test(question)) return "greeting";
  if (CASUAL.test(question)) return "casual";
  if (PRODUCT.test(question)) return "product";
  return "knowledge";
}

export function directIntentReply(intent: ConversationIntent, botName: string): string | null {
  if (intent === "greeting") return `Hello! I’m ${botName}. What would you like to know?`;
  if (intent === "casual") return `I’m here to help with questions about ${botName}. What can I help you find?`;
  return null;
}

export const unrelatedFallback =
  "I don’t have information about that here. I can help with questions covered by this site or its catalog.";

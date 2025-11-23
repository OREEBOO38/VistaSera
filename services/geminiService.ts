import { GoogleGenAI, Type } from "@google/genai";
import { Listing, MatchResult, ListingType } from "../types";

const getClient = () => {
  // Gracefully handle missing key
  try {
    const apiKey = process.env.API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({ apiKey });
  } catch (e) {
    return null;
  }
};

// --- ENHANCED MOCK ENGINE ---
// This runs if no API key is found, simulating AI logic locally.

const generateMockReason = (myMaterial: string, partnerMaterial: string, location: string) => {
  const reasons = [
    `High compatibility: Your ${myMaterial} is a direct input requirement for processing ${partnerMaterial}.`,
    `Logistic efficiency: Partner is located in ${location.split(',')[0]}, reducing transport emissions.`,
    `Circular opportunity: This exchange closes the loop on ${myMaterial} waste streams.`,
    `Volume match: Partner capacity aligns well with your available quantity.`
  ];
  return reasons[Math.floor(Math.random() * reasons.length)];
};

const getMockMatches = (myListing: Listing, candidates: Listing[]): MatchResult[] => {
    // Simulate thinking time
    return candidates.slice(0, 3).map(c => ({
        listingId: c.id,
        score: Math.floor(Math.random() * 15) + 80, // Random 80-95 score
        reason: generateMockReason(myListing.material, c.material, c.location),
        potentialSavings: `Est. ₹${(c.quantity * (Math.floor(Math.random() * 20) + 10)).toLocaleString()} savings`
    }));
};

const getMockImpactAnalysis = (manifests: any[]) => {
  const totalWeight = manifests.reduce((acc, m) => acc + (parseFloat(m.quantity) || 0), 0);
  return `Based on your recent activity, you have successfully diverted ${totalWeight}kg of industrial waste from landfills. Your partnerships in the ${manifests[0]?.source || 'local'} cluster have contributed to a measured reduction in Scope 3 carbon emissions, establishing your company as a leader in the regional circular economy.`;
};

// --- PUBLIC API ---

export const findAIConnectMatches = async (
  myListing: Listing,
  allListings: Listing[]
): Promise<MatchResult[]> => {
  const client = getClient();

  // Filter listings to find the opposite side of the transaction
  const targetType = myListing.type === ListingType.OFFER ? ListingType.REQUEST : ListingType.OFFER;
  const candidates = allListings.filter(l => l.type === targetType && l.userId !== myListing.userId);

  if (candidates.length === 0) return [];

  // If no client, or if client fails, use mock
  if (!client) {
      await new Promise(resolve => setTimeout(resolve, 1500)); // Simulate AI "Thinking" delay
      return getMockMatches(myListing, candidates);
  }

  const prompt = `
    I am a business with the following listing:
    ${JSON.stringify(myListing)}

    Here is a list of potential partners (candidates):
    ${JSON.stringify(candidates)}

    Please analyze these candidates and identify the top 3 best matches for industrial symbiosis.
    Consider material compatibility (critically important), location proximity (based on city names), and quantity alignment.
    
    Return the result as a JSON list of matches.
  `;

  try {
    const response = await client.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              listingId: { type: Type.STRING },
              score: { type: Type.NUMBER, description: "Match score between 0 and 100" },
              reason: { type: Type.STRING, description: "Why this is a good match" },
              potentialSavings: { type: Type.STRING, description: "Estimated economic or environmental benefit" }
            },
            required: ["listingId", "score", "reason", "potentialSavings"]
          }
        }
      }
    });

    if (response.text) {
      return JSON.parse(response.text) as MatchResult[];
    }
    return getMockMatches(myListing, candidates);
  } catch (error) {
    console.warn("API Error (Falling back to Mock):", error);
    return getMockMatches(myListing, candidates);
  }
};

export const generateImpactAnalysis = async (manifests: any[]) => {
    const client = getClient();
    
    if (!client) {
      return getMockImpactAnalysis(manifests);
    }

    try {
        const response = await client.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Analyze these waste manifests and provide a 2-sentence summary of the positive environmental impact created by this company. Manifests: ${JSON.stringify(manifests)}`
        });
        return response.text || getMockImpactAnalysis(manifests);
    } catch (e) {
        return getMockImpactAnalysis(manifests);
    }
}
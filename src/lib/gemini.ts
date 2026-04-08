import { GoogleGenAI, Modality, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export const generateTacticalAssessment = async (context: string) => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: context,
    config: {
      systemInstruction: "You are a senior tactical air intelligence analyst for the Turkish Air Force Joint Operations Center. Provide concise, professional military-style assessments. Use NATO brevity. Focus on immediate threats and recommended actions.",
      tools: [{ googleSearch: {} }],
    },
  });
  return {
    text: response.text,
    grounding: response.candidates?.[0]?.groundingMetadata?.groundingChunks,
  };
};

export const generateSatelliteImagery = async (location: string, description: string) => {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-image",
    contents: {
      parts: [
        {
          text: `High-resolution satellite imagery of ${location}. ${description}. Military surveillance style, thermal or infrared overlay, sharp details, top-down view.`,
        },
      ],
    },
    config: {
      imageConfig: {
        aspectRatio: "16:9",
      },
    },
  });

  for (const part of response.candidates[0].content.parts) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  return null;
};

export const generateVoiceBriefing = async (text: string) => {
  const response = await ai.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: [{ parts: [{ text: `Tactical Briefing: ${text}` }] }],
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: "Fenrir" },
        },
      },
    },
  });

  return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
};

export const fetchFlightDetails = async (callsign: string) => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Find the current flight plan for flight ${callsign}. Include origin airport, destination airport, aircraft type, and route if available. Return the data in a clear, structured format.`,
    config: {
      systemInstruction: "You are a flight intelligence specialist. Provide accurate, real-time flight data based on search results. Format the output as a concise summary.",
      tools: [{ googleSearch: {} }],
    },
  });
  return {
    text: response.text,
    grounding: response.candidates?.[0]?.groundingMetadata?.groundingChunks,
  };
};

export const analyzeIntelImage = async (base64Image: string) => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: {
      parts: [
        { inlineData: { data: base64Image, mimeType: "image/jpeg" } },
        { text: "Analyze this surveillance frame. Identify any aircraft, drones, or suspicious objects. Return a JSON object with: 'objects' (array of {label, confidence, position: {x, y}}), 'threatLevel' (LOW, MEDIUM, HIGH, CRITICAL), and 'summary' (brief tactical assessment)." },
      ],
    },
    config: {
      systemInstruction: "You are a tactical surveillance AI. Analyze the image for air contacts, drones, or anomalous activity. Be concise and use military terminology. Return ONLY valid JSON.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          objects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
                position: {
                  type: Type.OBJECT,
                  properties: {
                    x: { type: Type.NUMBER, description: "0-100 percentage from left" },
                    y: { type: Type.NUMBER, description: "0-100 percentage from top" },
                  },
                },
              },
            },
          },
          threatLevel: { type: Type.STRING, enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"] },
          summary: { type: Type.STRING },
        },
        required: ["objects", "threatLevel", "summary"],
      },
    },
  });
  return JSON.parse(response.text);
};

export const fetchOsintIntelligence = async (icao: string, callsign: string) => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Research aircraft with ICAO hex ${icao} and callsign ${callsign}. 
    Look for:
    1. Aircraft registration and owner/operator.
    2. Known associations (government, military, private corporation).
    3. Recent notable flight history or patterns.
    4. Any OSINT red flags (e.g., blocked registration, known for specific transport).
    Return the data in a professional intelligence report format.`,
    config: {
      systemInstruction: "You are an OSINT (Open Source Intelligence) specialist focusing on aviation. Provide detailed, verified intelligence about aircraft based on search results. Highlight any suspicious or interesting findings.",
      tools: [{ googleSearch: {} }],
    },
  });
  return {
    text: response.text,
    grounding: response.candidates?.[0]?.groundingMetadata?.groundingChunks,
  };
};

export const fetchHistoricalAnomalies = async (icao: string, callsign?: string) => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Investigate the historical flight data for aircraft with ICAO hex ${icao}${callsign ? ` (Callsign: ${callsign})` : ""}. 
    Search for:
    1. Any history of being used in conflict zones or sanctioned regions.
    2. Previous registrations or owners that might be suspicious.
    3. Patterns of "dark" flights (transponder off) or erratic behavior reported by OSINT communities.
    4. Mentions in investigative reports (e.g., Bellingcat, UN reports, etc.).
    Provide a summary of historical anomalies.`,
    config: {
      systemInstruction: "You are a specialized aviation investigator. Focus on identifying historical red flags and anomalies. Use search results to find mentions in investigative journalism and official reports.",
      tools: [{ googleSearch: {} }],
    },
  });
  return {
    text: response.text,
    grounding: response.candidates?.[0]?.groundingMetadata?.groundingChunks,
  };
};

export const predictFlightPath = async (aircraft: any) => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Predict the flight path for the next 30 minutes for this aircraft:
    Callsign: ${aircraft.callsign}
    ICAO: ${aircraft.id}
    Current Position: ${aircraft.lat}, ${aircraft.lon}
    Altitude: ${aircraft.alt}m
    Velocity: ${aircraft.vel}kt
    Heading: ${aircraft.hdg}°
    Squawk: ${aircraft.sqk}
    
    Based on its current trajectory and known threat patterns (e.g., heading towards high-value targets, erratic behavior, typical military flight paths), provide 6 predicted coordinates (lat, lon) at 5-minute intervals.
    Return ONLY a JSON object with a 'path' array of {lat, lon, timestamp} objects.`,
    config: {
      systemInstruction: "You are a tactical flight path prediction AI. Use current trajectory and aviation intelligence to forecast movement. Return ONLY valid JSON.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          path: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                lat: { type: Type.NUMBER },
                lon: { type: Type.NUMBER },
                timestamp: { type: Type.STRING },
              },
              required: ["lat", "lon", "timestamp"],
            },
          },
        },
        required: ["path"],
      },
    },
  });
  return JSON.parse(response.text);
};
